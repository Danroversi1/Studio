"""Write a self-contained local HTML review to stdout. Reads saved v5 results only."""
import json
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parent/"recall-v5"))
from pairs import ROOT, PREFIX, STATES, packet, parse, require, sha, state, truth


def build(split, data):
    rows = []
    batch,key = packet(split)
    metrics = data["metrics"]
    for example in batch:
        for q in example["queries"]:
            k = q["id"]
            t = data["traces"][k]
            observed = t["perception"]
            actual = truth(key[k])
            refs = t["pair"]
            rows.append(dict(
                id=k,question=q["text"],actual=STATES[state(actual)],reported=observed["state"],
                memories=[dict(**m,code=key[k][m["id"]]) for m in example["memories"]],
                chosen=list(observed["evidence"].values()), pair=refs, correctPair=actual==refs and len(actual)==2,
                posterior=t["posterior"], comparisons=t["pairContradiction"], scale=t["alignment"],
                error=k in metrics["paired"]["errors"], decision=t["policy"]["reason"]))
    return dict(rows=rows,metrics=metrics,oracle=data["oracles"],delta=data["disputeBrierDelta"])


if __name__ == "__main__":
    raw = (ROOT/(PREFIX+"thresholds.json")).read_bytes()
    settings = parse(raw)
    result = parse((ROOT/(PREFIX+"results.json")).read_bytes())
    require(sha(raw)==result["lock"] and sha((ROOT/(PREFIX+"pin.json")).read_bytes())==settings["pin"],
            "Study files differ")
    payload = dict(challenge=build("challenge",result["challenge"]),
                   calibration=build("calibration",settings["calibration"]),
                   cutoff=settings["settings"]["paired"]["coverageCutoff"], digest=sha(raw))
    content = json.dumps(payload,ensure_ascii=True,separators=(",",":")).replace("<","\\u003c")
    print((ROOT/"docs/receipt-recall-v5.template.html").read_text().replace("__PAYLOAD__",content))
