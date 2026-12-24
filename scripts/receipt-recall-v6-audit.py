"""Exploratory error counts after the freeze. Nothing here sets a score or cutoff."""
from collections import Counter
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent/"recall-v6"))
from fixture import ROOT, PREFIX, dump, parse, require, sha, generate
from run_study import registration, PIN, check_record
from memory import retrieve


def audit():
    report = parse((ROOT/(PREFIX+"results.json")).read_bytes())
    pin = registration()
    require(pin==PIN.read_bytes() and sha(pin)==report["pin"],"Registration changed")
    packets,key = generate()
    records,_ = retrieve(packets,replay=report["trace"])
    require(sha(dump(records))==report["deliveries"],"Delivery changed")
    counts, false, wrong, below = Counter(),Counter(),Counter(),Counter()
    for p in packets:
        uid=p["id"]
        r=records[uid]["context"]
        ref=key[uid]
        measurement=check_record(r,ref)
        pair=r["links"][0]
        counts[len(r["receipts"])]+=1
        if pair["cue"]<.5:
            if ref["kind"]=="dispute":
                below[ref["denialForm"]]+=1
            continue
        if measurement["exact"]:
            continue
        words={x["id"]:x["text"] for x in r["receipts"]}
        denial=words[pair["denial"]]
        # Surface wording from the procedural grammar only, never an entailment test.
        form=("hedge" if "wondered" in denial else
              "negative" if any(t in denial for t in ("did not","At no point","is false.")) else
              "affirmative")
        if ref["kind"]!="dispute":
            false[(ref["kind"],ref["axis"],form)]+=1
        else:
            wrong[(pair["support"]==ref["refs"]["support"],ref["axis"],form)]+=1
    print("Distinct delivered per world",sorted(counts.items()))
    print("Mean delivered",sum(n*c for n,c in counts.items())/len(records))
    print("False links by control type, axis and denial wording",sorted(false.items()))
    print("Wrong links by correct support, axis and denial wording",sorted(wrong.items()))
    print("Disputes below cutoff by denial form",sorted(below.items()))


if __name__=="__main__":
    audit()
