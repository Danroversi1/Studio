"""Reproducible synthetic study. No private data or live API mode."""
import sys
from pathlib import Path

import numpy as np
from inputs import (ROOT, HERE, PREFIX, SIDES, STATES, classifier, collect, dump, packet,
                    parse, require, sha, state, truth, validate_inputs)
from decision import COST, adjusted, arrays, calibrate, inference, softmax
from choice import choose

PIN = ROOT / (PREFIX+"pin.json")
LOCK = ROOT / (PREFIX+"thresholds.json")
ARMS = ("v3","noContext","uniform","primary")


def registration():
    previous = {}
    for v in ("v2","v3"):
        rel = f"benchmarks/receipt-recall-{v}.pin.json"
        content = (ROOT / rel).read_bytes()
        if v == "v3":
            require(sha(content) == "4e73e6aa3c328814b10f87b061214c755616f39322521307ca0de346e1a3c2c0",
                    "V3 pin changed")
        prior = parse(content)
        previous.update(prior["inputs"] if v == "v2" else prior)
        if v == "v3":
            previous[rel] = sha(content)
    previous.update({"benchmarks/receipt-recall-v3.thresholds.json":
                     "4a2dc3e1dddfeccb3c047d602839bdd322cc995b08c632c6c2e06213f82c6fc0",
                     "benchmarks/receipt-recall-v3.results.json":
                     "6efdaf84a05ef3f161d0f1b7ec3f00ec033093f2c9ca4c3001a69e9a4d410204"})
    require(all(sha((ROOT / name).read_bytes()) == h for name,h in previous.items()), "Prior files changed")
    validate_inputs()
    paths = [str(p.relative_to(ROOT)) for p in HERE.glob("*.py")]
    paths += [PREFIX+s for s in ("md","calibration.json","challenge.json")]
    return dump({"previous":previous,"study":{name:sha((ROOT/name).read_bytes()) for name in paths}})


def diagnostics(raw, labels, params):
    z, scales = arrays(raw)
    y = np.array([["CEN".index(labels[q][r["id"]]) for r in rows] for q,rows in raw.items()])
    def score(p):
        confusion = np.bincount((y*3+p.argmax(axis=-1)).ravel(),minlength=9).reshape(3,3)
        return {"CEN":confusion.tolist(),
                "brier":round(float(np.square(p - np.eye(3)[y]).sum(axis=-1).mean()),6)}
    return {"raw":score(softmax(z)), "scaled":score(softmax(z/params["temperature"])),
            "context":score(adjusted(z,scales,params["temperature"])),
            "discountedByClass":np.bincount(y[scales<1],minlength=3).tolist(),
            "fullyNeutralizedByClass":np.bincount(y[scales==0],minlength=3).tolist()}


def score(events, labels):
    require(set(events)==set(labels), "Mismatched keys")
    matrix = np.zeros((4,4),dtype=int)
    wrong, missed, false, costs = [], [], [], {}
    for q,e in events.items():
        actual = truth(labels[q])
        i,j = state(actual), STATES.index(e["state"])
        matrix[i,j] += 1
        exact = actual == e["evidence"]
        if j and not exact:
            wrong.append(q)
        if i==3 and not exact:
            missed.append(q)
        if j==3 and i!=3:
            false.append(q)
        # A correct state with an invalid receipt still counts as an error.
        costs[q] = int(COST[i,j]) if i!=j or exact else 5
    answered = int(matrix[:,1:].sum())
    return {"matrix":matrix.tolist(),"answered":answered,"errors":wrong,"missedDisputes":missed,
            "falseDisputes":false,"totalCost":sum(costs.values())}, costs


def evaluate(raw, labels, params):
    # No truth data, status key or choice input reaches inference.
    runs = {arm:{q:inference(q,rows,params,arm) for q,rows in raw.items()} for arm in ARMS}
    reports, costs = {}, {}
    for arm,outputs in runs.items():
        reports[arm], costs[arm] = score({q:event for q,(event,_) in outputs.items()},labels)
    evidence = {}
    for q,(event,details) in runs["primary"].items():
        # No trust supplied in the archive. The decision must defer.
        choice = choose(event,{})
        require(choice["side"]=="defer" and choice["evidence"]==event["evidence"],"Policy leak")
        evidence[q] = {"perception":event,"decision":choice,**details,
                       "discounts":{r["id"]:r["why"] for r in raw[q] if r["why"]}}
    loss = {}
    for q in raw:
        f = q.split("_")[0]
        loss[f] = loss.get(f,0) + costs["primary"][q]-costs["v3"][q]
    diffs = np.array(list(loss.values()))/2
    sample = np.random.default_rng(4311).choice(diffs,size=(2000,len(diffs))).mean(axis=1)
    r = reports["primary"]
    passed = (r["answered"]*2 >= len(raw) and 10*len(r["errors"]) <= r["answered"]
              and not r["missedDisputes"] and r["totalCost"] < reports["v3"]["totalCost"])
    return {"metrics":reports, "pairCheck":diagnostics(raw,labels,params),"visibilityErrors":0,
            "costDeltaPerQuery":round(float(diffs.mean()),5),
            "pairedFamilyInterval":np.round(np.percentile(sample,[2.5,97.5]),5).tolist(),
            "passes":passed,"traces":evidence}


def run(args):
    pin = registration()
    if args == ["pin"]:
        return pin
    require(PIN.read_bytes()==pin and len(args) in (2,3), "Pin or arguments invalid")
    folder = Path(args[1]).resolve()
    if args[0]=="calibrate" and len(args)==2:
        batch, labels = packet("calibration")
        raw = collect(batch,folder,classifier(folder))
        params, stability = calibrate(raw, labels)
        return dump({"pin":sha(pin),"params":params,"bootstrap":stability,
                     "calibration":evaluate(raw,labels,params)})
    require(args[0]=="exercise" and len(args)==3,"Public replay only")
    lock = LOCK.read_bytes()
    frozen = parse(lock)
    require(sha(lock)==args[2] and frozen["pin"]==sha(pin), "Wrong frozen calibration")
    infer = classifier(folder)
    output = {"lock":sha(lock)}
    for split in ("challenge","v3"):
        batch, labels = packet(split)
        raw = collect(batch,folder,infer)
        data = evaluate(raw,labels,frozen["params"])
        if split=="v3":
            old = parse((ROOT / "benchmarks/receipt-recall-v3.results.json").read_bytes())
            baseline = old["challenge"]["arms"]["slotsAll"]["joint"]
            r = data["metrics"]["v3"]
            require(r["answered"]==baseline["returned"] and r["errors"]==baseline["incorrect"]
                    and r["missedDisputes"]==baseline["missedConflicts"],"V3 regression mismatch")
        output[split] = data
    output["bothPublicGates"] = frozen["calibration"]["passes"] and output["challenge"]["passes"]
    return dump(output)


if __name__ == "__main__":
    sys.stdout.buffer.write(run(sys.argv[1:]))
