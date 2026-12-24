"""Public synthetic observations and bidirectional comparisons. No outcome input."""
import sys
from pathlib import Path
from random import Random
from itertools import product

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent / "recall-v4"))
import inputs as v4
from inputs import ROOT, SIDES, STATES, require, sha, dump, parse, truth, state, engine
from decision import adjusted, softmax
from choice import make_event

PREFIX = "benchmarks/receipt-recall-v5."
PRIOR = parse((ROOT / "benchmarks/receipt-recall-v4.thresholds.json").read_bytes())
TEMP = PRIOR["params"]["temperature"]


def packet(split):
    require(split in {"calibration","challenge"}, "Only new public sets")
    rng = Random("v5/" + split)
    packets, labels = [], {}
    for i,f in enumerate(parse((ROOT / (PREFIX+split+".json")).read_bytes())):
        require(set(f)=={"queries","labels","memories"} and len(f["queries"])==len(f["labels"])==2
                and len(f["memories"])==5, "Unexpected public format")
        order = rng.sample(range(5),5)
        item = {"id":str(i),"queries":[],"memories":[{"id":f"m{j}","text":f["memories"][k]}
                                                    for j,k in enumerate(order)]}
        for j,k in enumerate(rng.sample(range(2),2)):
            text = f["queries"][k]
            engine.hypothesis(text)
            q = f"q{i}_{j}"
            item["queries"].append({"id":q,"text":text})
            codes = f["labels"][k]
            require(len(codes)==5 and set(codes)<=set("ECN") and codes.count("E")<=1 and
                    codes.count("C")<=1, "Bad label")
            labels[q] = {f"m{j}":codes[k] for j,k in enumerate(order)}
        packets.append(item)
    return packets, labels


def validate():
    seen = set()
    for split in ["calibration","challenge"]:
        for packets, size in [(v4.packetize(split)[0],12),(v4.packet(split)[0],24)]:
            seen = v4.validate(packets, size, seen)
    for split in ["calibration","challenge"]:
        packets,key = packet(split)
        seen = v4.validate(packets,24,seen)
        states = [state(truth(row)) for row in key.values()]
        require([states.count(i) for i in range(4)]==[18,15,10,5], "Unexpected state counts")


def alignment(a,b):
    # The v4 scale checks both statements against the question. Also check
    # whether the two statements explicitly place events on different days.
    factor = min(a["scale"], b["scale"])
    for k in ("weekday","phase","season"):
        if a.get(k) and b.get(k) and a[k]!=b[k]:
            return 0.
    return factor


def compare(rows, infer):
    require(len(rows)==len({r["id"] for r in rows})==5, "Incomplete visibility")
    p = adjusted(np.array([r["z"] for r in rows]),np.array([r["scale"] for r in rows]),TEMP)
    refs, strengths = {}, []
    for sign,k in zip(SIDES,[1,0]):
        i = min(range(5),key=lambda j:(-p[j,k],rows[j]["id"]))
        strengths.append(float(p[i,k]))
        if p[i,k]>0:
            refs[sign] = rows[i]["id"]
    # If both single-sided winners coincide, select the highest-scoring
    # DISTINCT pair. A receipt is never compared with itself.
    i,j = min(((i,j) for i,j in product(range(5),repeat=2) if i!=j),
              key=lambda ij:(-p[ij[0],1]*p[ij[1],0],rows[ij[0]]["id"],rows[ij[1]]["id"]))
    a,b = rows[i],rows[j]
    pair = {}
    forward = reverse = scale = 0.
    if p[i,1] > 0 and p[j,0] > 0:
        pair = {"support":a["id"], "denial":b["id"]}
        both = np.asarray([infer(a["text"],b["text"]),infer(b["text"],a["text"])])
        forward, reverse = map(float,softmax(both/TEMP)[:,0])
        scale = alignment(a,b)
    return dict(refs=refs, pair=pair, strengths=strengths, forward=forward, reverse=reverse, scale=scale)


def collect(packets, assets, infer):
    visible = engine.project(packets)
    facts = engine.slots(assets,[m["text"] for group in visible for m in group])
    for r,attrs in zip((m for group in visible for m in group),facts):
        r.update(attrs)
    claims = [engine.hypothesis(q["text"]) for f in packets for q in f["queries"]]
    requests = iter(zip(claims,engine.slots(assets,claims)))
    raw, comparisons = {}, {}
    for f,memories in zip(packets,visible):
        for q in f["queries"]:
            claim,request = next(requests)
            rows = []
            for m in memories:
                scale, _ = v4.mismatch(claim,request,m["text"],m)
                rows.append({**m,"scale":scale,"z":infer(m["text"],claim),
                             "oldExcluded":bool(engine.mismatches(request,m))})
            raw[q["id"]] = rows
            comparisons[q["id"]] = compare(rows,infer)
    return raw,comparisons


def citation(row, action):
    if action==3:
        return row["pair"]
    if not action:
        return {}
    side = SIDES[action-1]
    return {side:row["refs"][side]} if side in row["refs"] else {}


def actions(row):
    return [i for i in range(1,4) if state(citation(row,i))==i]


def deliver(q,row,action):
    return make_event("observer",q,STATES[action],citation(row,action))
