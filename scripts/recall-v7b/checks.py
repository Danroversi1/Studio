"""Precommitted follow-up with independent input and result files. Never edits v7."""
import sys
from collections import Counter
from pathlib import Path
from normalize import normalized, deliver
from crossover import generate
import run_pairing as v7
from access import project
from pairing import parse_event
from fixture import dump,parse,require,sha
from behaviour import compare,audit

HERE=Path(__file__).resolve().parent
BASE=v7.BASE
PROBE="5881e6128080a63c491187308c7f5a64cf95a58ad5043ac438cd81405ba92137"
PREFIX="receipt-recall-v7b."
PIN=BASE/(PREFIX+"pin.json")


def registration():
    require(v7.registration()==v7.PIN.read_bytes(),"Original registration changed")
    files=[x for x in HERE.iterdir() if x.suffix==".py"]
    files+=[BASE/(PREFIX+"md"),v7.PIN,BASE/"receipt-recall-v7.results.json",BASE/"receipt-recall-v7.probe.json"]
    packets,key,edits=generate()
    return dump(dict(files={str(f.relative_to(v7.ROOT)):sha(f.read_bytes()) for f in files},probe=PROBE,
                     inputs=sha(dump(packets)),labels=sha(dump(key)),variants=sha(dump(edits))))


def run():
    packets,key,edits=generate()
    frames=project(packets)
    variants=dict(zip(edits,project(list(edits.values())),strict=True))
    scores={m:[] for m in v7.TYPES}
    interventions=[]
    hashes=[]
    for p,frame in zip(packets,frames,strict=True):
        uid=p["id"]
        gold=key[uid]
        views={m:deliver(frame,disjoint=True,mode=m) for m in v7.TYPES}
        hashes.append(sha(dump(views)))
        for m,packet in views.items():
            scores[m].append(v7.measured(packet,gold,packet["links"]))
        if uid in edits:
            other=deliver(variants[uid],disjoint=True)
            hashes.append(sha(dump(other)))
            ref=gold["refs"]
            test=compare(v7.full_packet(frame),ref["support"],ref["denial"],v7.full_packet(variants[uid]))
            both=(scores["checked"][-1]["exact"] and v7.measured(other,gold,other["links"])["exact"])
            interventions.append(dict(frame=gold["frame"],bothExact=both,trustFlip=test["trustFlip"],
                                      fixedReading=test["wordingInvariant"],
                                      linkUnchanged=views["checked"]["links"]==other["links"]))
    checks={k:v7.fraction(interventions,k) for k in ("trustFlip","fixedReading","linkUnchanged","bothExact")}
    summary={m:v7.aggregate(r) for m,r in scores.items()}
    errors=[]
    for k,v in {"support@1":.8,"support@3":.95,"denial@1":.8,"denial@3":.95,"both@3":.9}.items():
        if summary["checked"]["overall"][k]["rate"]<v:
            errors.append(k)
    for name,row in (summary["checked"]["mode"]|{"overall":summary["checked"]["overall"]}).items():
        if row["exact"]["rate"]<.8 or row["false"]["rate"]>.1:
            errors.append(name)
    language=v7.language_check(packets,key)
    if not language["passes"]:
        errors.append("artifacts")
    if not audit()["passes"] or any(x["rate"]<(.8 if k=="bothExact" else 1.) for k,x in checks.items()):
        errors.append("counterfactual")
    # Regression only. Retain the original artifact failure in its own report.
    old,labels,alternates=v7.generate()
    all_rows=[]
    changes=[]
    baseline=project(old)
    variants=dict(zip(alternates,project(list(alternates.values())),strict=True))
    for p,frame in zip(old,baseline,strict=True):
        uid=p["id"]
        out=deliver(frame,disjoint=True)
        all_rows.append(v7.measured(out,labels[uid],out["links"]))
        if uid in variants:
            alt=deliver(variants[uid],disjoint=True)
            changes.append(dict(frame=labels[uid]["frame"],same=out["links"]==alt["links"]))
    return dict(pin=sha(PIN.read_bytes()),queries=len(packets),questions=len({p["question"] for p in packets}),
                archives=len({tuple(sorted(p["words"])) for p in packets}),variants=len(edits),
                visibilityErrors=0,arms=summary,interventions=checks,artifacts=language,
                deliveryDigest=sha(dump(hashes)),proceduralPass=not errors,failures=errors,
                regression=dict(v7=v7.aggregate(all_rows,False),sameLinks=v7.fraction(changes,"same")))


def predict(path):
    data=path.read_bytes()
    require(sha(data) in (PROBE,v7.PROBE),"Expected a committed synthetic diagnostic")
    entries=parse(data)
    require(len(entries)==(40 if sha(data)==PROBE else 20),"Unexpected diagnostic size")
    packets=[dict(id=f"case{i}",question=e["question"],words=e["texts"]) for i,e in enumerate(entries)]
    outputs=[]
    for frame in project(packets):
        require(len(frame["receipts"])==2,"Expected two reports")
        out=deliver(frame,disjoint=True)
        parsed=[parse_event(normalized(s)) is not None for s in
                [frame["question"]]+[r["text"] for r in frame["receipts"]]]
        outputs.append(dict(links=out["links"],parsed=parsed))
    return dict(pin=sha(PIN.read_bytes()),probe=sha(data),outputs=outputs)


def grade(file,record):
    results=predict(file)
    require(record.read_bytes()==dump(results),"Prediction digest mismatch")
    stats=Counter()
    errors=[]
    for i,(r,t) in enumerate(zip(results["outputs"],parse(file.read_bytes()),strict=True)):
        label=t["expected"]
        require(label in ("dispute","compatible","unresolved"),"Invalid reference")
        stats[label]+=1
        stats[label+"FullyParsed"]+=int(all(r["parsed"]))
        good=(len(r["links"])==1 and r["links"][0]["support"]==f"case{i}-0" and
              r["links"][0]["denial"]==f"case{i}-1") if label=="dispute" else not r["links"]
        stats[label+"Correct"]+=int(good)
        if not good:
            errors.append(i)
    return dict(counts=dict(stats),errorRowsZeroBased=errors,predictions=sha(record.read_bytes()))


if __name__=="__main__":
    args=sys.argv[1:]
    pin=registration()
    if args==["pin"]:
        sys.stdout.buffer.write(pin)
    else:
        require(pin==PIN.read_bytes(),"Pin mismatch")
        if args==["run"]:
            result=run()
        elif len(args)==2 and args[0]=="predict":
            result=predict(Path(args[1]))
        elif len(args)==3 and args[0]=="grade":
            result=grade(Path(args[1]),Path(args[2]))
        else:
            raise ValueError("Use pin, run, predict or grade")
        sys.stdout.buffer.write(dump(result))
