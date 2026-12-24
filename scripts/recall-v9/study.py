"""One frozen comparison. Prediction has no parameter for a key."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import unicodedata
from collections import Counter
from dataclasses import asdict

from metrics import score, SLOTS
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "recall-v8b"))
import transfer
import adapter
import study8
from study8 import ROOT, BASE, dump, require, sha, project, Extractor
from identity import Names
from ranges import resolve

PREFIX = "receipt-recall-v9."
PIN = BASE / (PREFIX+"pin.json")
PRED = BASE / (PREFIX+"predictions.json")
HASHES = {
    "input": "e8e5ec60d315411097ab1647df731ef5fcf8a75cdded3f55fee5dc8f79d52950",
    "registry": "be3bef11d19ed80200986ca14cf28946007cb6e6d8e75ae709d77f980fa015dd",
    "gold": "fc993badda0c027617bb647fe8afa0c82f4c54c7d15298d9e4b3412fe87a3da7",
}


def pin():
    require(transfer.pin() == transfer.PIN.read_bytes(), "Changed v8b protocol")
    original = (HERE/"cast-names.ts").read_bytes().replace(b"../../lib/rehearsal/types", b"./types")
    require(hashlib.sha256(original).hexdigest() ==
            "75757e77c661921d0b4705b88d9fb6663818490063c8df2ea53cb7c7dcdd361b", "Changed #71 resolver")
    deps = [p for p in HERE.iterdir() if p.suffix in (".ts", ".py")]
    deps.extend([BASE/(PREFIX+"md"), transfer.PIN, transfer.MODEL, ROOT/"package-lock.json"])
    deps.extend(ROOT/"lib/rehearsal"/(m+".ts") for m in
                ("silence", "types", "receipts", "story-records", "forecast-trust"))
    return dump(dict(files={str(p.relative_to(ROOT)):sha(p) for p in deps}, commitments=HASHES))


def load(path, kind):
    raw = Path(path).read_bytes()
    require(hashlib.sha256(raw).hexdigest() == HASHES[kind], "Unexpected "+kind)
    return json.loads(raw)


def models():
    model, names = Extractor(), Names()
    card = dump(dict(v8=model.fingerprint(), identity=names.version(), pin=sha(transfer.PIN)))
    require(card == transfer.MODEL.read_bytes(), "Weight drift")
    return model, names


def identifier(aliases, value):
    name = " ".join(re.findall(r"[^\W_]+", unicodedata.normalize("NFKC", value).lower()))
    ids = {a["id"] for a in aliases if a["name"] == name}
    return next(iter(ids)) if len(ids) == 1 else None


def reject(reason):
    return {"unresolved": reason}


def export(c, actor, item, source):
    if not actor or not item:
        return reject("registry/unknown or ambiguous extracted span")
    a, b = c.window.start, c.window.end
    if (a.day, a.beat) < (1, 0) or (b.day, b.beat) > (8, 0) or c.source != source:
        return reject("validator/source or time")
    return dict(actor=actor, action=c.action, object=item, polarity=c.polarity,
                interval=[a.day, a.beat, b.day, b.beat], source=source)


def baseline(result, roster, source):
    c = result.claim
    if c is None:
        return reject("validator/"+result.reason)
    return export(c, identifier(roster["people"], c.actor),
                  identifier(roster["things"], c.object), source)


def registered(model, span, text, source):
    if "unresolved" in span:
        return span, None
    # A time comparison is not evidence of negative polarity. Reject scope
    # ambiguity rather than assign "no later than" to the event.
    if re.search(r"\b(no (earlier|later) than|not (before|after)|not only|was to|"
                 r"plans?|planning|intends?|going to|will|hopes?|proposed|promised|"
                 r"to be (checked|examined|inspected))\b", text, re.I):
        return reject("validator/scope or modality"), None
    r = adapter.interpreted(model, span["masked"], source, None, False)[0]
    c = r.claim
    if not c:
        return reject("validator/"+r.reason), asdict(r)
    if (c.actor != "zelia" or (c.action,c.object) !=
            (("occupy","342") if span["room"] else ("inspect","pump"))):
        return reject("validator/role disagreement"), asdict(r)
    if c.window != resolve(text):
        return reject("validator/time changed"), asdict(r)
    return export(c,span["actor"],span["object"],source), asdict(r)


def predict(inputs, opening):
    m = models()
    rows, registry = load(inputs, "input"), load(opening, "registry")
    require(len(rows) == len({r["id"] for r in rows}) == 64 and
            all(set(r) == {"id","text"} for r in rows), "Bad input")
    require(set(registry) == {"actors","objects"} and len(registry["actors"]) == 10
            and len(registry["objects"]) == 16, "Unexpected roster")
    frames = project([dict(id=r["id"], words=[r["text"]], question="visibility trap") for r in rows])
    seen = [f["receipts"][0] for f in frames]
    require(len(frames) == len(rows) and all(len(f["receipts"]) == 1 for f in frames), "Visibility")
    job = dict(registry=registry, texts=[r["text"] for r in seen])
    process = subprocess.run(["node","--import","tsx",str(HERE/"batch.ts")],
                             input=dump(job), cwd=ROOT, check=True, stdout=subprocess.PIPE)
    batch = json.loads(process.stdout)
    outputs = {}
    for row,f,r,span in zip(rows,frames,seen,batch["spans"],strict=True):
        text,source = r["text"], r["sourceRef"]
        old = adapter.readings(m,text,source)[0]
        new,model_trace = registered(m[0], span, text, source)
        outputs[row["id"]] = dict(envelope=f, resolution=span,
            baseline=baseline(old,batch,source), registered=new, oldRead=asdict(old), newRead=model_trace)
    return dump(dict(pin=sha(PIN), weights=sha(transfer.MODEL), visibilityErrors=0,
                     hidden=4*len(rows), outputs=outputs, controls=batch["controls"]))


def stats(key, answers):
    report = score(key,answers)
    report["rejectionStages"] = dict(Counter(p["unresolved"].split("/")[0]
        for p in answers.values() if "unresolved" in p))
    report["mismatches"] = {i:[s for s in SLOTS if p[s] != key[i][s]]
        for i,p in answers.items() if "unresolved" not in p and "unresolved" not in key[i] and p != key[i]}
    report["falseIDs"] = sorted(i for i,p in answers.items() if "unresolved" in key[i] and "unresolved" not in p)
    report["missedIDs"] = sorted(i for i,p in answers.items() if "unresolved" not in key[i] and "unresolved" in p)
    return report


def grade(gold, frozen):
    require(sha(PRED) == frozen, "Prediction digest mismatch")
    data = json.loads(PRED.read_bytes())
    require(data["pin"] == sha(PIN) and data["weights"] == sha(transfer.MODEL), "Wrong run")
    key = load(gold, "gold")
    require(len(key) == 64 and Counter((g["action"],g["polarity"]) for g in key.values()
        if "unresolved" not in g) == {(a,p):12 for a in ("inspect","occupy")
                                              for p in ("positive","negative")}, "Wrong mix")
    arms = {}
    for a in ("baseline","registered"):
        answers = {i:r[a] for i,r in data["outputs"].items()}
        arms[a] = stats(key,answers)
        arms[a]["byAction"] = {op:dict(exact=sum(answers[i]==key[i] for i in key if key[i].get("action")==op),
                                        n=24) for op in ("inspect","occupy")}
    for a, examples in data["controls"].items():
        require(len(examples) == len({r["id"] for r in examples}) == 8,"Bad control ledger")
        arms[a] = stats({r["id"]:r["gold"] for r in examples}, {r["id"]:r["prediction"] for r in examples})
    x = arms["registered"]
    checks = {a:arms[a]["answerable"]==n and arms[a]["exact"]["tp"]==n and arms[a]["falseAccepts"]==0
              for a,n in [("exchange",5),("structured",4)]}
    checks.update(visibility=data["visibilityErrors"]==0 and data["hidden"]==256,
                  exact=x["exact"]["tp"]>=39, unsafe=x["falseAccepts"]<=1)
    pairs=Counter()
    for i,g in key.items():
        if "unresolved" not in g:
            r=data["outputs"][i]
            pairs["both" if r["baseline"]==g==r["registered"] else "oldOnly" if r["baseline"]==g
                  else "newOnly" if r["registered"]==g else "neither"]+=1
    return dump(dict(arms=arms, paired=dict(pairs), checks=checks, passed=all(checks.values()), predictions=frozen))


def main(args):
    spec = pin()
    if args == ["pin"]:
        return spec
    require(PIN.read_bytes() == spec, "Changed registration")
    if len(args)==3 and args[0]=="predict":
        return predict(*args[1:])
    if len(args)==3 and args[0]=="grade":
        return grade(*args[1:])
    raise ValueError("Use pin, predict INPUT REGISTRY, or grade KEY PREDICTION_SHA256")


if __name__ == "__main__":
    sys.stdout.buffer.write(main(sys.argv[1:]))
