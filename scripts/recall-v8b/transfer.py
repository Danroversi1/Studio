"""Separate transfer test. Never fits on or reprocesses either v8 answer packet."""
from pathlib import Path
import sys
from collections import Counter
import json
from identity import Names,augmented,FAMILY
import adapter
import study8 as prior
from study8 import BASE,ROOT,digest,dump,require,sha,Extractor,project,targets,metric
from development import PEOPLE,fixture
import re

PREFIX="receipt-recall-v8b."
PIN=BASE/(PREFIX+"pin.json")
MODEL=BASE/(PREFIX+"model.json")
PRED=BASE/(PREFIX+"predictions.json")
INPUT="3b654f3f750e61211ce8f68a1b3087e1883fb13d0a4f74e56c538316ac892331"
KEY="c4b48114eb82a8471832f3d6700bb39113c8d28475b8caf0059ee507d38da43e"


def full_names():
    packets,key=fixture()
    # Every pair shares a given name. Preserve the whole identity.
    members={name:"Kara "+name+(" "+FAMILY[i%len(FAMILY)] if i%2==0 else "")
             for i,name in enumerate(PEOPLE)}
    def replace(s):
        return re.sub(r"\b("+"|".join(PEOPLE)+r")\b",lambda m:members[m[0]],s)
    for p in packets:
        p.update(question=replace(p["question"]),words=[replace(s) for s in p["words"]])
    return packets,key


def pin():
    require(prior.PIN.read_bytes()==dump(prior.pin()),"v8 changed")
    files=[p for p in Path(__file__).resolve().parent.glob("*.py")]
    files+=[BASE/(PREFIX+"md"),prior.PIN,prior.MODEL]
    return dump(dict(files={str(x.relative_to(ROOT)):sha(x) for x in files},inputs=INPUT,key=KEY,
                     development=digest(full_names()),supervision=digest(list(augmented()))))


def metrics(rows,key,clustered):
    require(set(rows)==set(key),"Mismatched records")
    result={}
    for name in adapter.MODES:
        scores=targets(rows,key,name)
        def summarize(sub):
            return {m:metric(sub,m,clustered) for m in ("exact","false","complete") if any(m in r for r in sub)}
        result[name]=dict(overall=summarize(scores),
            groups={g:summarize([r for r in scores if r["group"]==g]) for g in sorted({r["group"] for r in scores})},
            misses=[r["id"] for r in scores if r.get("exact",1)==0],
            falseLinks=[r["id"] for r in scores if r.get("false")])
    return result


def grade(file):
    require(sha(file)==KEY,"Unregistered key")
    rec=json.loads(PRED.read_bytes())
    require(rec["inputs"]==INPUT and rec["pin"]==sha(PIN) and rec["model"]==sha(MODEL),"Prediction mismatch")
    gold=json.loads(file.read_bytes())
    require(Counter(x["label"] for x in gold.values())=={"dispute":32,"compatible":16,"unresolved":16},
            "Unexpected label distribution")
    require(Counter(x["support"] for x in gold.values() if x["label"]=="dispute")=={0:16,1:16},"Bad order")
    key={}
    for uid,x in gold.items():
        idx=x["support"]
        key[uid]=dict(group=("support"+str(idx) if x["label"]=="dispute" else x["label"]),
                      refs=[idx,1-idx] if x["label"]=="dispute" else [])
    scores=metrics(rec["outputs"],key,False)
    h=scores["primary"]
    checks=dict(exact=h["overall"]["exact"]["hits"]>=26,false=h["overall"]["false"]["hits"]<=3,
                compatibleRead=h["groups"]["compatible"]["complete"]["hits"]>=12,
                ordered=min(h["groups"]["support"+str(j)]["exact"]["hits"] for j in (0,1))>=12)
    methods=Counter(r["method"] for v in rec["outputs"].values() for r in v["receipts"])
    controls={a:dict(gains=sorted(set(s["misses"])-set(h["misses"])),
                     losses=sorted(set(h["misses"])-set(s["misses"]))) for a,s in scores.items() if a!="primary"}
    return dump(dict(arms=scores,transferChecks=checks,transferPass=all(checks.values()),comparisons=controls,
                     key=KEY,predictions=sha(PRED),receiptMethods=dict(methods)))


def main(args):
    registration=pin()
    if args==["pin"]:
        return registration
    require(PIN.read_bytes()==registration,"Protocol changed")
    if len(args)==2 and args[0]=="grade":
        return grade(Path(args[1]))
    original,identity=Extractor(),Names()
    require(original.fingerprint()==json.loads(prior.MODEL.read_bytes())["weights"],"Changed v8 fit")
    card=dump(dict(v8=original.fingerprint(),identity=identity.version(),pin=sha(PIN)))
    if args==["fit"]:
        return card
    require(card==MODEL.read_bytes(),"Fitted weights changed")
    def evaluate(packets):
        views=adapter.predict((original,identity),sha(MODEL),project(packets))
        require(len({p["id"] for p in packets})==len(views)==len(packets),"Duplicate query")
        return {p["id"]:out for p,out in zip(packets,views,strict=True)}
    if args==["development"]:
        packets,key=full_names()
        rows=evaluate(packets)
        scores=metrics(rows,key,True)
        passed=all(v["exact"]["rate"]>=.9 and v["false"]["rate"]<=.05 and v["complete"]["rate"]>=.9
                   for v in scores["primary"]["groups"].values())
        return dump(dict(arms=scores,passes=passed,visibilityErrors=0,fingerprint=digest(rows)))
    require(len(args)==2 and args[0]=="predict" and sha(Path(args[1]))==INPUT,"Expected second packet")
    inputs=json.loads(Path(args[1]).read_bytes())
    require(len(inputs)==64 and all(set(x)=={"id","question","texts"} and len(x["texts"])==2 for x in inputs),
            "Unexpected packet")
    rows=evaluate([dict(id=x["id"],question=x["question"],words=x["texts"]) for x in inputs])
    return dump(dict(pin=sha(PIN),inputs=INPUT,model=sha(MODEL),visibilityErrors=0,outputs=rows))


if __name__=="__main__":
    sys.stdout.buffer.write(main(sys.argv[1:]))
