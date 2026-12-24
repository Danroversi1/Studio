"""Frozen offline pipeline. The only external packet accepted is a committed synthetic probe."""
from collections import Counter
from pathlib import Path
import sys
import numpy as np

import artifact
import behaviour
from access import ROOT,HERE,project
from worlds import generate,AXES
from pairing import deliver,parse_event,conflict
import fixture as old
from fixture import require,dump,parse,sha
from memory import retrieve
from run_study import registration as v6_registration

BASE=ROOT/"benchmarks"
PREFIX="receipt-recall-v7."
PIN=BASE/(PREFIX+"pin.json")
PROBE="e92b2cf405bf2f2b9256c0d3bc927055ce9534905041bf9d4d419bc1ec3e8d1c"
SIDES=("support","denial")
TYPES=("checked","polarity","anyValue")
DRAWS=np.random.default_rng(708).integers(32,size=(2000,32))


def registration():
    require(sha(v6_registration())=="04162224db6884bb424becd5e817952fc1530f55b7f7f5f2577d29e1910f065f","v6 changed")
    files=[x for x in HERE.iterdir() if x.suffix in {".py",".ts"}]
    files+=[BASE/(PREFIX+"md"),BASE/"receipt-recall-v6.results.json",
            ROOT/"lib/rehearsal/story-records.ts",ROOT/"scripts/witnessed-hunches.ts"]
    worlds,key,rewrites=generate()
    return dump(dict(probe=PROBE,archives=sha(dump(worlds)),labels=sha(dump(key)),
                     variants=sha(dump(rewrites)),files={str(f.relative_to(ROOT)):sha(f.read_bytes()) for f in files}))


def fraction(rows,metric):
    # Paired questions, rewrites and all controls in a template stay together.
    totals=np.zeros((32,2),dtype=np.int64)
    for r in rows:
        if r.get(metric) is not None:
            totals[r["frame"]]+=[int(r[metric]),1]
    n,d=totals.sum(axis=0)
    require(all(totals[:,1]>0),"Missing template or empty metric")
    t=totals[DRAWS].sum(axis=1)
    ci=np.percentile(t[:,0]/t[:,1],[2.5,97.5])
    return dict(hits=int(n),n=int(d),rate=round(float(n/d),6),cluster95=ci.round(6).tolist())


def measured(view,g,links):
    gold=g["refs"]
    ids={side:[r["id"] for r in view["candidates"][side]] for side in SIDES}
    require(set(ids["support"]+ids["denial"])=={r["id"] for r in view["receipts"]},"Citation error")
    row={k:g[k] for k in ("frame","axis","mode","control")}
    for side in gold:
        for k in (1,3):
            row[f"{side}@{k}"]=gold[side] in ids[side][:k]
    exact=len(links)==1 and all(links[0][side]==gold.get(side) for side in SIDES)
    if len(gold)==2:
        for k in (1,3):
            row[f"both@{k}"]=all(row[f"{s}@{k}"] for s in SIDES)
        row.update(exact=exact,wrong=bool(links) and not exact,miss=not links)
    else:
        row["false"]=bool(links)
    return row


def aggregate(rows,extra=True):
    names=["support@1","support@3","denial@1","denial@3","both@1","both@3","exact","false","wrong","miss"]
    out=dict(overall={k:fraction(rows,k) for k in names})
    if extra:
        for group in ["mode","axis","control"]:
            out[group]={v:{m:fraction([r for r in rows if r[group]==v],m) for m in ("exact","false")}
                        for v in sorted({r[group] for r in rows})}
    return out


def language_check(packets,key):
    data=[dict(frame=key[p["id"]]["frame"],label=int(len(key[p["id"]]["refs"])==2),
               question=p["question"],texts=p["words"]) for p in packets]
    report=artifact.audit(data)
    report["methods"]["repetition"]=artifact.repetition(data)
    report["passes"] &= report["methods"]["repetition"]["balancedAccuracy"]<=.5
    return report


def v6_comparison():
    p,key=old.generate()
    past=parse((BASE/"receipt-recall-v6.results.json").read_bytes())
    records,_=retrieve(p,replay=past["trace"])
    require(sha(dump(records))==past["deliveries"],"Unexpected v6 replay")
    raw,guarded=[],[]
    for uid,record in records.items():
        view=record["context"]
        g=dict(key[uid],control="old",mode="old")
        q=parse_event(view["question"])
        by_id={r["id"]:parse_event(r["text"]) for r in view["receipts"]}
        original=[r for r in view["links"][:1] if r["cue"]>=.50]
        # Replace the threshold decision only, without retrieving another record.
        checked=[r for r in view["links"] if conflict(q,by_id[r["support"]],by_id[r["denial"]])]
        raw.append(measured(view,g,original))
        guarded.append(measured(view,g,checked))
    return dict(original=aggregate(raw,False),guard=aggregate(guarded,False),artifacts=language_check(p,key))


def full_packet(frame):
    # Neutral full inventory for an intervention on interpretation alone.
    return dict(frame,candidates={s:[dict(id=r["id"]) for r in frame["receipts"]] for s in SIDES})


def study():
    packets,key,variants=generate()
    frames=project(packets)
    altframes=dict(zip(variants,project(list(variants.values())),strict=True))
    comparisons={mode:[] for mode in TYPES}
    counters=[]
    identities=[]
    first={}
    # All calls to deliver use only an authorized frame and the common room assumption.
    for p,frame in zip(packets,frames,strict=True):
        uid=p["id"]
        g=key[uid]
        views={mode:deliver(frame,disjoint=True,mode=mode) for mode in TYPES}
        for mode,v in views.items():
            comparisons[mode].append(measured(v,g,v["links"]))
        primary=views["checked"]
        identities.append(sha(dump(views)))
        first.setdefault(g["axis"]+str(g["label"]),dict(packet=primary,reference=g))
        if uid in variants:
            changed=altframes[uid]
            other=deliver(changed,disjoint=True)
            identities.append(sha(dump(other)))
            same=primary["links"]==other["links"]
            before=comparisons["checked"][-1]["exact"]
            after=measured(other,g,other["links"])["exact"]
            ref=g["refs"]
            test=behaviour.compare(full_packet(frame),ref["support"],ref["denial"],full_packet(changed))
            counters.append(dict(frame=g["frame"],trustFlip=test["trustFlip"],
                                 fixedReading=test["wordingInvariant"],linkUnchanged=same,
                                 bothExact=before and after))
            if not (before and after):
                first.setdefault("changedOrLost",dict(before=primary,after=other,reference=g))
    outcomes={mode:aggregate(c) for mode,c in comparisons.items()}
    balance=language_check(packets,key)
    tests=behaviour.audit()
    invariance={m:fraction(counters,m) for m in ["trustFlip","fixedReading","linkUnchanged","bothExact"]}
    limits={"support@1":.8,"denial@1":.8,"support@3":.95,"denial@3":.95,"both@3":.90,"exact":.80}
    main=outcomes["checked"]
    failures=[m for m,v in limits.items() if main["overall"][m]["rate"]<v]
    if main["overall"]["false"]["rate"]>.10:
        failures.append("false")
    for family,sub in main["mode"].items():
        if sub["exact"]["rate"]<.8 or sub["false"]["rate"]>.1:
            failures.append(family)
    if not balance["passes"]:
        failures.append("artifacts")
    if not tests["passes"] or any(invariance[k]["rate"]<1 for k in ("trustFlip","fixedReading","linkUnchanged")):
        failures.append("counterfactual")
    if invariance["bothExact"]["rate"]<.8:
        failures.append("joint paraphrase accuracy")
    return dict(passes=not failures,failures=failures,pin=sha(PIN.read_bytes()),arms=outcomes,
                artifacts=balance,belief=tests,interventions=invariance,v6=v6_comparison(),
                deliveries=sha(dump(identities)),examples=first,visibilityErrors=0,
                archives=len({tuple(sorted(p["words"])) for p in packets}),
                questions=len({p["question"] for p in packets}),queries=len(packets),variants=len(variants))


def predict_probe(file):
    raw=file.read_bytes()
    require(sha(raw)==PROBE,"Only the specified synthetic probe")
    items=parse(raw)
    require(len(items)==20,"Wrong packet size")
    packets=[dict(id="probe"+str(i),question=x["question"],words=x["texts"]) for i,x in enumerate(items)]
    outputs=[deliver(f,disjoint=True) for f in project(packets)]
    return dict(probe=PROBE,pin=sha(PIN.read_bytes()),outputs=outputs)


def grade_probe(file,predictions):
    record=predict_probe(file)
    require(predictions.read_bytes()==dump(record),"Predictions changed")
    errors=[]
    counts=Counter()
    for i,(entry,out) in enumerate(zip(parse(file.read_bytes()),record["outputs"],strict=True)):
        label=entry["expected"]
        require(label in ("dispute","compatible","unresolved"),"Unexpected label")
        counts[label]+=1
        linked=bool(out["links"])
        if label=="dispute":
            good=linked and out["links"][0]["support"]==f"probe{i}-0" and out["links"][0]["denial"]==f"probe{i}-1"
        else:
            good=not linked
        counts[label+"Correct"]+=int(good)
        if not good:
            errors.append(i)
    return dict(counts=dict(counts),errorRowsZeroBased=errors,predictions=sha(dump(record)))


if __name__=="__main__":
    args=sys.argv[1:]
    pin=registration()
    if args==["pin"]:
        sys.stdout.buffer.write(pin)
    else:
        require(pin==PIN.read_bytes(),"Pin mismatch")
        if args==["run"]:
            output=study()
        elif len(args)==2 and args[0]=="predict":
            output=predict_probe(Path(args[1]))
        elif len(args)==3 and args[0]=="grade":
            output=grade_probe(Path(args[1]),Path(args[2]))
        else:
            raise ValueError("Use pin, run, predict or grade")
        sys.stdout.buffer.write(dump(output))
