"""Read the frozen trace, verify the replay and export a network-free case viewer."""
from pathlib import Path
import json
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent/"recall-v6"))
from fixture import ROOT, PREFIX, dump, parse, require, sha, generate
from run_study import registration, PIN, check_record, evaluate
from memory import retrieve
from belief import update


def example():
    # Separate assumed observations for the interactive example. No gold labels,
    # retrieved text, model scores, personality or real-world decision in this path.
    base = dict(reader="reader",occurred=dict(day=1,beat=1))
    first = dict(base,id="a",sourceRef="A",received=dict(day=2,beat=1),
                 stance="support",lineage="first")
    answers = []
    for second,trust in [("second",{"A":.8,"B":.75}),("second",{"A":.75,"B":.8}),
                         ("second",{"A":.8,"B":.8}),("first",{"A":.8,"B":.75}),
                         (None,{"A":.8,"B":.75})]:
        other = dict(base,id="b",sourceRef="B",received=dict(day=3,beat=1),
                     stance="denial", lineage=second)
        audit = update("reader","The gate opened",[first,other],trust)
        answers.append(audit)
    return answers


def export():
    raw = (ROOT/(PREFIX+"results.json")).read_bytes()
    report = parse(raw)
    pin = registration()
    require(pin==PIN.read_bytes() and sha(pin)==report["pin"],"Registration changed")
    packets,key=generate()
    records,trace=retrieve(packets,replay=report["trace"])
    require(sha(dump(records))==report["deliveries"],"Delivery changed")
    require(raw==dump(dict(pin=sha(pin),uniqueTextComparisons=len(trace["scores"]),trace=trace,
                           cases=len(records),visibilityErrors=0,deliveries=report["deliveries"],
                           **evaluate(records,key))),"Result changed")
    data=[]
    for packet in packets:
        uid=packet["id"]
        item=key[uid]
        armdata=[]
        for arm in ("context","plain"):
            row=records[uid][arm]
            ref=check_record(row,item)
            best=row["links"][0]
            if ref["cue"]<.5:
                category="miss" if item["kind"]=="dispute" else "quiet"
            elif len(item["refs"])<2:
                category="false"
            else:
                category="hit" if ref["exact"] else "wrong"
            armdata.append([category,[[int(r["id"][-1]) for r in row["candidates"][s]]
                                      for s in ("support","denial")],
                            int(best["support"][-1]),int(best["denial"][-1]),
                            best["sameEvent"],best["cue"]])
        data.append([uid,packet["question"],packet["words"],item["kind"],item["axis"],
                     {int(k[-1]):v for v,k in item["refs"].items()},armdata])
    payload=dict(cases=data,arms=[report["arms"][k]["overall"] for k in ("context","plain")],
                 demo=example(),passed=report["passes"])
    page=(ROOT/"docs/receipt-recall-v6.template.html").read_text()
    return page.replace("/*OFFLINE_DATA*/",json.dumps(payload,separators=(",",":")).replace("<","\\u003c"))


if __name__=="__main__":
    print(export())
