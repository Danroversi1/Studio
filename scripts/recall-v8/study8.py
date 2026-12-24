"""Hash-locked offline study. Freeze materials, fit, predict, commit and only then grade."""
from pathlib import Path
from collections import Counter
import hashlib
import json
import math
import sys
import numpy as np
import scipy
import sklearn

from access8 import project,ROOT,HERE
from development import fixture
from ledger import predict,digest
from learn import Extractor,training

INPUT="43fad27c2af6532e7c89ff4eb49eeefb2da1926aedfe8bb6f98c2262c2b53e1a"
KEY="22159827ad2f43389b4bc4f2cef5efb8e3c99a25afa3c39f269a6acd73d0c486"
BASE=ROOT/"benchmarks"
PREFIX="receipt-recall-v8."
PIN=BASE/(PREFIX+"pin.json")
MODEL=BASE/(PREFIX+"model.json")
PRED=BASE/(PREFIX+"predictions.json")
ARMS=("hybrid","trained","rules","equal")


def require(condition,reason):
    if not condition:
        raise ValueError(reason)


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def dump(data):
    return (json.dumps(data,sort_keys=True,indent=2,allow_nan=False)+"\n").encode()


def pin():
    deps=[x for x in HERE.iterdir() if x.suffix in (".py",".ts")]
    deps+=[BASE/(PREFIX+"md"),BASE/"receipt-recall-v2.addendum.md",
           ROOT/"scripts/recall-v7b/normalize.py",ROOT/"scripts/recall-v7/pairing.py",
           BASE/"receipt-recall-v6.templates.json",ROOT/"lib/rehearsal/story-records.ts",
           ROOT/"scripts/witnessed-hunches.ts"]
    versions=[np.__version__,scipy.__version__,sklearn.__version__]
    require(versions==["2.3.5","1.17.0","1.8.0"],"Numerical runtime changed")
    return dict(files={str(p.relative_to(ROOT)):sha(p) for p in deps},
                blindInputs=INPUT,blindKey=KEY,runtime=versions,
                development=digest(fixture()),supervision=digest(training()))


def targets(rows,key,arm):
    result=[]
    for uid,v in rows.items():
        item=key[uid]
        refs=item["refs"]
        links=v[arm]["links"]
        entry=dict(complete=int(v[arm]["complete"]))
        if refs:
            entry["exact"]=int(len(links)==1 and [links[0]["support"],links[0]["denial"]]==refs)
        else:
            entry["false"]=int(bool(links))
        result.append(dict(id=uid,**item,**entry))
    return result


def metric(rows,k,clustered):
    pool=[r for r in rows if k in r]
    n=len(pool)
    hits=sum(x[k] for x in pool)
    p=hits/n
    if clustered:
        totals=np.zeros((32,2),dtype=int)
        for row in pool:
            totals[row["frame"]]+=[row[k],1]
        require(all(totals[:,1]>0),"Empty cluster")
        draws=np.random.default_rng(818).integers(32,size=(2000,32))
        z=totals[draws].sum(axis=1)
        interval=np.percentile(z[:,0]/z[:,1],[2.5,97.5]).tolist()
    else:
        # Descriptive Wilson score interval. Synthetic examples can share wording.
        z=1.95996398454
        d=1+z*z/n
        a=p+z*z/(2*n)
        b=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))
        interval=[max(0.,(a-b)/d),min(1.,(a+b)/d)]
    return dict(hits=hits,n=n,rate=round(p,6),interval95=[round(i,6) for i in interval])


def score(rows,key,clustered):
    require(set(rows)==set(key),"Missing or extra predictions")
    result={}
    for arm in ARMS:
        measures=targets(rows,key,arm)
        def summarize(subset):
            return {k:metric(subset,k,clustered) for k in ["exact","false","complete"] if any(k in r for r in subset)}
        groups=sorted({r["group"] for r in measures})
        result[arm]=dict(overall=summarize(measures),
                         groups={g:summarize([r for r in measures if r["group"]==g]) for g in groups},
                         misses=[r["id"] for r in measures if r.get("exact",1)==0],
                         falseLinks=[r["id"] for r in measures if r.get("false")])
    return result


def evaluate(model,version,packets):
    frames=project(packets)
    output=predict(model,version,frames)
    require(len({p["id"] for p in packets})==len(frames)==len(output),"Count mismatch")
    return {p["id"]:o for p,o in zip(packets,output,strict=True)}


def development(model,version):
    packets,key=fixture()
    rows=evaluate(model,version,packets)
    summary=score(rows,key,True)
    h=summary["hybrid"]
    checks={g:v["exact"]["rate"]>=.90 and v["false"]["rate"]<=.05 and
            v["complete"]["rate"]>=.90 for g,v in h["groups"].items()}
    return dict(arms=summary,checks=checks,passes=all(checks.values()),visibilityErrors=0,
                fingerprint=digest(rows),model=version,questions=len(rows))


def blind(model,version,input_path):
    require(sha(input_path)==INPUT,"Only the frozen 64 inputs are allowed")
    raw=json.loads(input_path.read_bytes())
    require(len(raw)==64 and all(set(p)=={"id","question","texts"} and len(p["texts"])==2
                                 for p in raw),"Wrong blind schema")
    packets=[dict(id=p["id"],question=p["question"],words=p["texts"]) for p in raw]
    rows=evaluate(model,version,packets)
    return dict(model=version,pin=sha(PIN),inputs=INPUT,visibilityErrors=0,outputs=rows)


def grade(path):
    require(sha(path)==KEY,"Only the agreed answer key")
    predictions=json.loads(PRED.read_bytes())
    require(predictions["inputs"]==INPUT and predictions["model"]==json.loads(MODEL.read_bytes())["weights"]
            and predictions["pin"]==sha(PIN),"Prediction mismatch")
    key=json.loads(path.read_bytes())
    require(Counter(x["label"] for x in key.values())==dict(dispute=32,compatible=16,unresolved=16),
            "Unexpected label distribution")
    require(Counter(x["support"] for x in key.values() if x["label"]=="dispute")=={0:16,1:16},
            "Unexpected ordering")
    references={}
    for uid,x in key.items():
        idx=x["support"]
        refs=[idx,1-idx] if x["label"]=="dispute" else []
        references[uid]=dict(refs=refs,group="support"+str(idx) if refs else x["label"])
    rows=predictions["outputs"]
    arms=score(rows,references,False)
    primary=arms["hybrid"]
    h=primary["overall"]
    checks=dict(exact=h["exact"]["hits"]>=26,false=h["false"]["hits"]<=3,
                compatibleRead=primary["groups"]["compatible"]["complete"]["hits"]>=12,
                ordered=min(primary["groups"]["support"+str(j)]["exact"]["hits"] for j in [0,1])>=12)
    paired=dict(gained=sorted(set(arms["rules"]["misses"])-set(primary["misses"])),
                lost=sorted(set(primary["misses"])-set(arms["rules"]["misses"])))
    methods=Counter(r["method"] for v in rows.values() for r in v["receipts"])
    return dict(arms=arms,receiptMethods=dict(methods),versusRules=paired,transferChecks=checks,
                transferPass=all(checks.values()),predictions=sha(PRED),key=KEY)


def main(args):
    registration=dump(pin())
    if args==["pin"]:
        return registration
    require(registration==PIN.read_bytes(),"Protocol changed")
    if len(args)==2 and args[0]=="grade":
        return dump(grade(Path(args[1])))
    model=Extractor()
    version=model.fingerprint()
    card=dump(dict(pin=sha(PIN),weights=version,examples=len(training()),
                   sentenceFeatures=len(model.sentences.vocabulary_),
                   tokenFeatures=len(model.tokens.vocabulary_)))
    if args==["fit"]:
        return card
    require(card==MODEL.read_bytes(),"Fitted model changed")
    if args==["development"]:
        return dump(development(model,version))
    if len(args)==2 and args[0]=="predict":
        return dump(blind(model,version,Path(args[1])))
    raise ValueError("Use pin, fit, development, predict or grade")


if __name__=="__main__":
    sys.stdout.buffer.write(main(sys.argv[1:]))
