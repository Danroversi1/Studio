"""Public, synthetic, point-in-time perception. No labelled batches enter the model."""
from pathlib import Path
from random import Random
import re
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "recall-v3"))
import engine
from core import ROOT, dump, parse, require, sha, validate
from study import packetize

PREFIX = "benchmarks/receipt-recall-v4."
STATES = ("unknown", "supported", "denied", "disputed")
SIDES = ("support", "denial")
OLD_SETTINGS = parse((ROOT / "benchmarks/receipt-recall-v3.thresholds.json").read_bytes())["settings"]["slotsAll"]
WORDS = re.compile("[a-z0-9]+")
UNCERTAIN = re.compile(r"\b(might|maybe|possibly|perhaps|rumou?rs?|unconfirmed|uncertain|speculat\w*|"
                       r"suspect\w*|wondered|allegedly|unclear|unsure|could have|may have)\b", re.I)
OPPOSITES = ("north south east west", "left right", "upstairs downstairs", "upper lower",
             "front back", "first second third fourth", "red blue green black white yellow orange purple")
STOP = set("the this that a an his her their our on in of to with and by from at for was is had has".split())


def packet(split):
    if split == "v3":
        batch, labels = packetize("challenge")
        return batch, {q:{m:s[0].upper() for m,s in row.items()} for q,row in labels.items()}
    require(split in ("calibration", "challenge"), "Public splits only")
    data = parse((ROOT / (PREFIX + split + ".json")).read_bytes())
    rng = Random("v4/" + split)
    batch, labels = [], {}
    for i, raw in enumerate(data):
        require(set(raw) == {"queries","labels","memories"} and
                len(raw["queries"]) == len(raw["labels"]) == 2 and len(raw["memories"]) == 5, "Shape")
        order = rng.sample(range(5), 5)
        f = {"id":str(i), "queries":[], "memories":[
            {"id":f"m{j}", "text":raw["memories"][k]} for j,k in enumerate(order)]}
        for j,k in enumerate(rng.sample(range(2),2)):
            q = f"q{i}_{j}"
            encoded = raw["labels"][k]
            require(len(encoded)==5 and set(encoded)<=set("ECN") and
                    max(encoded.count("E"), encoded.count("C")) <= 1, "Ambiguous key")
            engine.hypothesis(raw["queries"][k])
            labels[q] = {f"m{p}":encoded[x] for p,x in enumerate(order)}
            f["queries"].append({"id":q, "text":raw["queries"][k]})
        batch.append(f)
    return batch, labels


def truth(row):
    return {side:mid for side,code in zip(SIDES, "EC") for mid,label in row.items() if label == code}


def state(refs):
    return int("support" in refs) + 2*int("denial" in refs)


def validate_inputs():
    seen = set()
    for split in ("calibration", "challenge"):
        old, _ = packetize(split)
        seen = validate(old, 12, seen)
    for split in ("calibration", "challenge"):
        batch, labels = packet(split)
        seen = validate(batch, 24, seen)
        states = [state(truth(row)) for row in labels.values()]
        require([states.count(i) for i in range(4)] == [18,15,10,5], "State counts changed")


def mismatch(claim, request, passage, receipt):
    """Discount only inferred denials. Missing fields alone never indicate a mismatch."""
    strong, weak = [], []
    for field in ("weekday", "phase", "season"):
        if request.get(field) and receipt.get(field) and request[field] != receipt[field]:
            strong.append(field)
    person = claim.split()[0].casefold()
    words = set(WORDS.findall(passage.casefold()))
    other = receipt.get("speaker") or receipt.get("actor")
    if other and person not in other.split():
        if person not in words:
            strong.append("other named subject")
        elif request.get("action") == receipt.get("action"):
            weak.append("possible role reversal")
    a, b = (set(WORDS.findall((x.get("object") or "").casefold())) - STOP for x in (request, receipt))
    if a and b:
        for group in OPPOSITES:
            left, right = a.intersection(group.split()), b.intersection(group.split())
            if len(left) == len(right) == 1 and left != right:
                strong.append("incompatible qualifier")
                break
        if a.isdisjoint(b) and request.get("action") == receipt.get("action"):
            weak.append("different object wording")
    if UNCERTAIN.search(passage):
        weak.append("hedge")
    return (0.0 if strong else 0.5 if weak else 1.0), strong + weak


def classifier(folder):
    import numpy as np
    import onnxruntime as ort
    import tokenizers
    require((np.__version__, ort.__version__, tokenizers.__version__) == ("2.3.5","1.23.2","0.22.1"),
            "Runtime changed")
    engine.check_assets(folder)
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = opts.inter_op_num_threads = 1
    opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
    model = ort.InferenceSession(str(folder / "nli.onnx"), opts, providers=["CPUExecutionProvider"])
    tokenizer = tokenizers.Tokenizer.from_file(str(folder / "nli-tokenizer.json"))
    tokenizer.no_padding()
    tokenizer.no_truncation()

    def raw(text, claim):
        tokens = tokenizer.encode(text, claim)
        require(len(tokens.ids) <= 512, "Too long")
        feed = {"input_ids":np.array([tokens.ids], dtype=np.int64),
                "attention_mask":np.array([tokens.attention_mask], dtype=np.int64)}
        z = model.run(None, feed)[0][0].astype(np.float64)
        require(z.shape == (3,) and np.isfinite(z).all(), "Unexpected NLI output")
        return z.tolist()
    return raw


def collect(batch, folder, infer):
    visible = engine.project(batch)
    descriptions = engine.slots(folder, [m["text"] for f in visible for m in f])
    for m,d in zip((x for f in visible for x in f),descriptions):
        m.update(d)
    claims = [engine.hypothesis(q["text"]) for f in batch for q in f["queries"]]
    requests = iter(zip(claims, engine.slots(folder, claims)))
    result = {}
    for f, receipts in zip(batch, visible):
        for q in f["queries"]:
            claim, request = next(requests)
            rows = []
            for r in receipts:
                scale, why = mismatch(claim, request, r["text"], r)
                rows.append({"id":r["id"], "z":infer(r["text"], claim), "scale":scale, "why":why,
                             "oldExcluded":bool(engine.mismatches(request, r))})
            result[q["id"]] = rows
    return result
