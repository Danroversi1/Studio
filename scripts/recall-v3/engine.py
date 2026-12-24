"""No key or future records cross the Story Time boundary into the models."""
import json
from pathlib import Path
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "recall-v2"))
from core import ROOT, dump, parse, require, sha  # noqa: E402

LABELS = ("contradiction", "entailment", "neutral")
MANIFEST = parse((HERE / "assets.json").read_bytes())
WEEK = "monday tuesday wednesday thursday friday saturday sunday".split()
PHASE = dict(morning="am", dawn="am", afternoon="pm", evening="eve", dusk="eve", night="night")
SEASON = "spring summer winter autumn".split()


def hypothesis(text):
    # A deliberately narrow task. No entity or completion supplied by a passage.
    parts = re.fullmatch(r"Did ([A-Z][a-z]+) ([a-z]+) (.+)\?", text)
    require(parts and parts[1] not in {"The", "A", "An"} and parts[2] != "not", "Unsupported question")
    return f"{parts[1]} did {parts[2]} {parts[3]}."


def time_slots(text):
    words = set(re.findall("[a-z]+", text.lower()))
    # A range or two clauses can mention multiple times. Unknowns pass through.
    if words.intersection({"before", "after", "until", "between", "since", "from"}):
        return {}
    result = {}
    for name, mapping in (("weekday", {x:x for x in WEEK}), ("phase", PHASE),
                          ("season", {x:x for x in SEASON})):
        values = {mapping[w] for w in words if w in mapping}
        if len(values) == 1:
            result[name] = values.pop()
    return result


def mismatches(request, receipt):
    # Explicit metadata must match. The archive's sourceRef is not a speaker.
    differences = []
    for field in ("occurred", "received"):
        for k, value in request.get(field, {}).items():
            require(k in ("day", "beat"), "Bad clock selector")
            if receipt[field][k] != value:
                differences.append(field + "." + k)
    for field in ("source", "sourceRef"):
        if field in request and request[field] != receipt[field]:
            differences.append(field)
    for field in ("speaker", "actor", "weekday", "phase", "season"):
        a, b = request.get(field), receipt.get(field)
        if a and b and a != b:
            differences.append(field)
    return differences


def project(packets):
    raw = subprocess.run(["node", "--import", "tsx", str(HERE / "project.ts")], cwd=ROOT,
                         input=dump(packets), capture_output=True, check=True)
    receipts = parse(raw.stdout)
    require(len(receipts) == len(packets), "Missing family")
    for family, visible in zip(packets, receipts):
        expected = [(r["id"], r["text"], i+1) for i, r in enumerate(family["memories"])]
        require(expected == [(r["id"], r["text"], r["occurred"]["day"]) for r in visible]
                and all(r["reader"] == "observer" and r["received"] == r["occurred"]
                        and r["source"] == "assumption" and r["sourceRef"] == f"recall-v1/m{i}"
                        for i, r in enumerate(visible)), "Unexpected record, clock or provenance")
    return receipts


def slots(folder, texts):
    result = subprocess.run([sys.executable, "-I", "-B", str(HERE / "slots.py"), str(folder / "nlp"),
                             MANIFEST["parser"]], input=dump(texts), stdout=subprocess.PIPE, check=True)
    rows = parse(result.stdout)
    require(len(texts) == len(rows), "Missing slot extraction")
    return [{**row, **time_slots(t)} for t, row in zip(texts, rows)]


def check_assets(folder):
    for name, (_, expected) in MANIFEST["assets"].items():
        require(sha((folder / name).read_bytes()) == expected, "Asset changed: " + name)
    config = parse((folder / "nli-config.json").read_bytes())
    require(config["id2label"] == {str(i): name for i, name in enumerate(LABELS)}, "Label order")


def local(folder):
    import numpy as np
    import onnxruntime as ort
    import tokenizers
    require((np.__version__, ort.__version__, tokenizers.__version__) == ("2.3.5", "1.23.2", "0.22.1"),
            "Runtime changed")
    check_assets(folder)
    options = ort.SessionOptions()
    options.intra_op_num_threads = options.inter_op_num_threads = 1
    options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
    options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL

    def model(name, tokens):
        sess = ort.InferenceSession(str(folder / name), options, providers=["CPUExecutionProvider"])
        tok = tokenizers.Tokenizer.from_file(str(folder / tokens))
        tok.no_padding()
        tok.no_truncation()
        names = {x.name for x in sess.get_inputs()}

        def run(text, pair=None):
            ids = tok.encode(text, pair)
            require(len(ids.ids) <= (256 if pair is None else 512), "Long input")
            features = {"input_ids": ids.ids, "attention_mask": ids.attention_mask, "token_type_ids": ids.type_ids}
            feed = {k: np.array([features[k]], dtype=np.int64) for k in names}
            vals = sess.run(None, feed)[0][0].astype(np.float64)
            require(np.isfinite(vals).all(), "Nonfinite scores")
            return vals
        return run

    encoder = model("encoder.onnx", "bi-tokenizer.json")
    nli = model("nli.onnx", "nli-tokenizer.json")

    def vector(text):
        values = encoder(text).mean(axis=0)
        require(values.shape == (384,) and np.linalg.norm(values) > 0, "Embedding shape")
        return values / np.linalg.norm(values)

    def verify(premise, claim):
        logits = nli(premise, claim)
        require(logits.shape == (3,), "NLI shape")
        p = np.exp(logits - logits.max())
        return dict(zip(LABELS, (round(float(x), 6) for x in p / p.sum())))
    return vector, verify


def predict(packets, folder, models, legacy=False):
    # Offline replay. Extract once per witnessed receipt in a process with no
    # questions, type codes, pair labels, importance weights or outcome data.
    visible = project(packets)
    features = slots(folder, [m["text"] for family in visible for m in family])
    for record, attrs in zip((m for f in visible for m in f), features):
        record.update(attrs)
    queries = [q for f in packets for q in f["queries"]]
    claims = [q["text"] if legacy else hypothesis(q["text"]) for q in queries]
    requests = iter(zip(claims, slots(folder, claims)))
    vector, verify = models
    result = {}
    for family, memories in zip(packets, visible):
        for query in family["queries"]:
            claim, request = next(requests)
            exclusions = {r["id"]: mismatches(request, r) for r in memories}
            q = vector(query["text"])
            rows = []
            # Score the union for the all-visible control. Each ablation below
            # ranks only its eligible set and cannot see an excluded score.
            for r in memories:
                rows.append({"id": r["id"], "excluded": exclusions[r["id"]],
                             "cosine": round(float(q @ vector(r["text"])), 6),
                             "nli": {} if legacy else verify(r["text"], claim)})
            result[query["id"]] = rows
    return result


def shortlist(rows, filtered, k):
    available = [r for r in rows if not filtered or not r["excluded"]]
    return sorted(available, key=lambda r: (-r["cosine"], r["id"]))[:k]
