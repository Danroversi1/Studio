"""Preregistered procedural stress test. No independent-file or production mode."""
from pathlib import Path
import sys
import numpy as np

from fixture import HERE, ROOT, PREFIX, generate, sha, require, dump, parse
from memory import SIDES, retrieve

PIN = ROOT/(PREFIX+"pin.json")
CUTS = (.25,.5,.75)


def registration():
    old = ROOT/"benchmarks/receipt-recall-v4.pin.json"
    require(sha(old.read_bytes())=="d1d0515897973d8710e8ac9a1a91a2ed86de3df86dbbc8cfef1f93897c490b64","Prior changed")
    prev = parse(old.read_bytes())
    require(all(sha((ROOT/f).read_bytes())==h for f,h in (prev["previous"]|prev["study"]).items()),"Dependency changed")
    files = [PREFIX+"templates.json",PREFIX+"md","benchmarks/receipt-recall-v2.addendum.md"]
    files += [str(x.relative_to(ROOT)) for x in HERE.iterdir() if x.suffix in {".py",".ts"}]
    packets, key = generate()
    return dump({"inputs":sha(dump(packets)), "answers":sha(dump(key)),
                 "files":{f:sha((ROOT/f).read_bytes()) for f in files}})


def check_record(row,gold):
    refs = gold["refs"]
    selected = row["candidates"]
    ids = {side:[m["id"] for m in selected[side]] for side in SIDES}
    require({r["id"] for r in row["receipts"]}==set(ids["support"]+ids["denial"]), "Uncited record")
    ranks = {side:ids[side].index(mid)+1 if mid in ids[side] else 4 for side,mid in refs.items()}
    best = row["links"][0]
    return {"ranks":ranks,"cue":best["cue"],
            "exact":len(refs)==2 and all(best[s]==refs[s] for s in SIDES)}


def ratio(num,den):
    return {"hits":int(num),"n":int(den),"rate":round(num/den,6) if den else None}


def rates(data):
    disputed = [r for r in data if len(r["ranks"])==2]
    negative = [r for r in data if len(r["ranks"])<2]
    table = {}
    for side in SIDES:
        ranks = [r["ranks"][side] for r in data if side in r["ranks"]]
        for k in (1,3):
            table[f"{side}@{k}"] = ratio(sum(x<=k for x in ranks),len(ranks))
    for k in (1,3):
        table[f"both@{k}"] = ratio(sum(max(r["ranks"].values())<=k for r in disputed),len(disputed))
    for tau in CUTS:
        table[f"truePair{tau}"] = ratio(sum(r["cue"]>=tau and r["exact"] for r in disputed),len(disputed))
        table[f"falsePair{tau}"] = ratio(sum(r["cue"]>=tau for r in negative),len(negative))
        table[f"wrongPair{tau}"] = ratio(sum(r["cue"]>=tau and not r["exact"] for r in disputed),len(disputed))
    return table


def evaluate(records,key):
    require(set(records)==set(key),"Missing evaluation records")
    res, examples = {}, []
    for arm in ["plain","context"]:
        measurements = {uid:check_record(views[arm],key[uid]) for uid,views in records.items()}
        def summarize(field,value):
            return rates([r for uid,r in measurements.items() if key[uid][field]==value])
        overall = rates(list(measurements.values()))
        per_template = [summarize("frame",i) for i in range(32)]
        # Every frame has the same counts and remains intact in the bootstrap.
        indices = np.random.default_rng(608).integers(32,size=(2000,32))
        for metric,s in overall.items():
            vals = np.array([r[metric]["hits"]/r[metric]["n"] for r in per_template])
            require(abs(vals.mean()-s["rate"])<1e-6,"Unequal template weights")
            s["templateInterval"] = np.round(np.percentile(vals[indices].mean(1),[2.5,97.5]),5).tolist()
        strata = {name:{v:summarize(name,v) for v in sorted({r[name] for r in key.values()})}
                  for name in ("axis","kind","supportForm","denialForm")}
        res[arm] = {"overall":overall,"strata":strata}
        if arm=="context":
            for label,rule in [("correct link",lambda r:r["cue"]>=.5 and r["exact"]),
                               ("false link",lambda r:r["cue"]>=.5 and len(r["ranks"])<2),
                               ("missed side",lambda r:len(r["ranks"])==2 and 4 in r["ranks"].values()),
                               ("missed link",lambda r:r["cue"]<.5 and len(r["ranks"])==2)]:
                uid = next((q for q,m in measurements.items() if rule(m)),None)
                if uid:
                    examples.append({"category":label,"id":uid,"reference":key[uid],"delivery":records[uid][arm]})
    metrics = res["context"]["overall"]
    requirements = {"support@1":.80, "denial@1":.80, "support@3":.95, "denial@3":.95,
                    "both@3":.90, "truePair0.5":.80}
    failures = [m for m,floor in requirements.items() if metrics[m]["rate"]<floor]
    if metrics["falsePair0.5"]["rate"]>.10:
        failures.append("falsePair0.5")
    return {"arms":res,"examples":examples,"failed":failures,"passes":not failures}


def main(args):
    pin = registration()
    if args==["pin"]:
        return pin
    require(pin==PIN.read_bytes(),"Registration mismatch")
    require(args==["replay"] or len(args)==2 and args[0]=="stress","Only pinned synthetic cases")
    packets,key=generate()
    if args==["replay"]:
        saved = parse((ROOT/(PREFIX+"results.json")).read_bytes())
        records, trace = retrieve(packets,replay=saved["trace"])
    else:
        records, trace = retrieve(packets,Path(args[1]).resolve())
    result=evaluate(records,key)
    return dump(dict(pin=sha(pin), uniqueTextComparisons=len(trace["scores"]),trace=trace, cases=len(records),
                     visibilityErrors=0, deliveries=sha(dump(records)), **result))


if __name__=="__main__":
    sys.stdout.buffer.write(main(sys.argv[1:]))
