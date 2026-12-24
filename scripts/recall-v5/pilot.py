"""Local-only synthetic v5 study. Labels enter only fitting, scoring and named oracle checks."""
from pathlib import Path
import sys
import numpy as np

from pairs import (ROOT,HERE,PREFIX,SIDES,STATES,PRIOR,actions,collect,deliver,make_event,
                   parse,dump,sha,require,state,truth,packet,validate,v4)
from joint import ARMS,GRID,FOLDS,train,predict,pick,maxima,cutoff
from choice import choose
from decision import COST,decide,inference,logistic
from experiment import score

PIN = ROOT/(PREFIX+"pin.json")
LOCK = ROOT/(PREFIX+"thresholds.json")
V4 = ROOT/"benchmarks/receipt-recall-v4.results.json"


def manifest():
    v = "benchmarks/receipt-recall-v4."
    frozen = {v+"pin.json":"d1d0515897973d8710e8ac9a1a91a2ed86de3df86dbbc8cfef1f93897c490b64",
              v+"thresholds.json":"4dc4985b21946b97f1ae641e55891dfd63edb55d324bcc2680e654497bbeff13",
              v+"results.json":"82ffede46b3ef55447c516e692364c0265f8fa81627cd8ba25f646951dd106ec"}
    prior = parse((ROOT/(v+"pin.json")).read_bytes())
    chain = frozen | prior["previous"] | prior["study"]
    require(all(sha((ROOT/f).read_bytes())==val for f,val in chain.items()),"Earlier study changed")
    validate()
    paths = [PREFIX+s for s in ["md","calibration.json","challenge.json"]]
    paths += [str(f.relative_to(ROOT)) for f in HERE.glob("*.py")]
    return dump({"v4":frozen, "files":{name:sha((ROOT/name).read_bytes()) for name in paths}})


def label_array(labels,ids):
    require(set(ids)==set(labels),"Unexpected labels")
    return np.array([state(truth(labels[q])) for q in ids])


def family_ids(ids):
    return np.array([int(q.split("_")[0][1:]) for q in ids])


def report(events,labels):
    s,loss = score(events,labels)
    n = s["answered"]
    return {**s,"risk":round(len(s["errors"])/n,6) if n else None,
            "coverage":round(n/len(events),6),"disputes":int(sum(s["matrix"][3]))}


def oracles(labels,refs,pairs=None):
    # Feed exact state probabilities through the unchanged v4 action selector.
    # Separate retrieval ceilings from the cost rule with gold citations.
    results = {}
    arms = ["trueState","trueStateAndReferences"]
    if pairs is not None:
        arms.append("trueStateWithPairFallback")
    for name in arms:
        events = {}
        for q,label in labels.items():
            key = truth(label)
            available = key if name=="trueStateAndReferences" else refs[q]
            if name=="trueStateWithPairFallback" and len(key)==2 and pairs[q]:
                available = pairs[q]
            action,cited,_ = decide([float(s in key) for s in SIDES],available)
            events[q] = make_event("observer",q,STATES[action],cited)
        results[name] = report(events,labels)
    return results


def historical():
    output = {"boxCeilings":[float(logistic(a+3*b)) for a,b in PRIOR["params"]["primary"]]}
    for name,split in [("calibration",PRIOR["calibration"]),("challenge",parse(V4.read_bytes())["challenge"])]:
        rows = split["traces"]
        labels = v4.packet(name)[1]
        estimates = np.array([d["sideProbabilities"] for d in rows.values()])
        e,c = estimates.T
        # U=e+c. The other losses minus U are 5-6e+9J, 5-6c+9J and 4-3(e+c).
        jmin = np.maximum(0.,e+c-1.)
        gap = np.minimum.reduce([5-6*e+9*jmin, 5-6*c+9*jmin, 4-3*(e+c)])
        output[name] = {"observedMaxima":estimates.max(axis=0).tolist(),
                        "maxSum":float(max(e+c)), "minGapOverDependence":float(min(gap)),
                        **oracles(labels,{q:t["best"] for q,t in rows.items()})}
    return output


def review(ids,rows,p,settings,labels):
    events, costs, traces, confidences = {},{},{},[]
    for q,row,prob in zip(ids,rows,p):
        k,s = pick(prob,row)
        confidences.append(s)
        action = k if s >= settings["coverageCutoff"] else 0
        events[q] = deliver(q,row,action)
        # Keep the same direct posterior. Swap only the decision rule.
        risks = prob @ COST
        allowed = [0]+actions(row)
        best = min(risks[j] for j in allowed)
        old = next(j for j in (0,3,1,2) if j in allowed and risks[j]<=best+1e-12)
        costs[q] = deliver(q,row,old)
        choice = choose(events[q],{})
        require(choice["side"]=="defer" and choice["evidence"]==events[q]["evidence"],"Choice leak")
        traces[q] = dict(perception=events[q],policy=choice,posterior=np.round(prob,8).tolist(),
                         bestSingle=row["refs"],pair=row["pair"],
                         pairContradiction=[row["forward"],row["reverse"]],alignment=row["scale"])
    y = label_array(labels,ids)
    stats = report(events,labels)
    stats["underV4Costs"] = report(costs,labels)
    stats["maxima"] = maxima(p)
    stats["disputeBrier"] = float(np.mean((p[:,3]-(y==3))**2))
    stats["meanLogLoss"] = float(-np.log(p[np.arange(len(y)),y]).mean())
    return stats,traces,confidences


def interval(values,ids):
    # Paired scenario bootstrap with predictions fixed.
    family = family_ids(ids)
    grouped = np.array([np.mean(values[family==i]) for i in np.unique(family)])
    draws = np.random.default_rng(159).choice(grouped,(2000,len(grouped))).mean(axis=1)
    return {"mean":float(grouped.mean()),"central95":np.percentile(draws,[2.5,97.5]).tolist()}


def evaluate(batch,labels,assets,settings=None):
    raw, comparisons = collect(batch,assets,v4.classifier(assets))
    ids = list(comparisons)
    rows = list(comparisons.values())
    y = label_array(labels,ids)
    groups = family_ids(ids)%FOLDS
    learned, scores, probs = {},{},{}
    baseline = {}
    for q in ids:
        baseline[q],_ = inference(q,raw[q],PRIOR["params"],"primary")
    scores["frozenV4"] = report(baseline,labels)
    for arm in ARMS:
        if settings is None:
            config,p = train(rows,y,groups,arm)
        else:
            config = settings[arm]
            p = predict(rows,config,arm)
        probs[arm] = p
        scores[arm],details,conf = review(ids,rows,p,config,labels)
        if arm=="paired":
            traces,primary_conf = details,conf
        learned[arm] = config
    # Oracle inputs are constructed after all real predictions and never reused.
    oracle = oracles(labels,{q:row["refs"] for q,row in comparisons.items()},
                     {q:row["pair"] for q,row in comparisons.items()})
    delta = (probs["paired"][:,3]-(y==3))**2-(probs["priorOnly"][:,3]-(y==3))**2
    main = scores["paired"]
    passes = main["answered"]*2>=len(ids) and len(main["errors"])*10<=main["answered"] and not main["missedDisputes"]
    output = dict(metrics=scores,oracles=oracle,traces=traces,visibilityErrors=0,
                  disputeBrierDelta=interval(delta,ids), passes=passes)
    if settings is None:
        # Descriptive stability of the fixed out-of-fold quantile, not a full refit interval.
        units = np.array([np.where(family_ids(ids)==i)[0] for i in range(24)])
        draws = np.random.default_rng(853).integers(0,24,(2000,24))
        output["conditionalCutoff95"] = np.percentile(
            [cutoff(np.array(primary_conf)[units[d].ravel()]) for d in draws],[2.5,97.5]).tolist()
    return learned,output


def run(args):
    pin = manifest()
    if args==["pin"]:
        return pin
    require(pin==PIN.read_bytes(), "Protocol changed")
    if len(args)==2 and args[0]=="calibrate":
        settings,assessment = evaluate(*packet("calibration"),Path(args[1]).resolve())
        return dump(dict(pin=sha(pin),lambdas=GRID,settings=settings,calibration=assessment,historical=historical()))
    require(len(args)==3 and args[0]=="exercise","Only public fixtures are available")
    raw = LOCK.read_bytes()
    lock = parse(raw)
    require(lock["pin"]==sha(pin) and sha(raw)==args[2],"Broken calibration chain")
    _,scores = evaluate(*packet("challenge"),Path(args[1]).resolve(),settings=lock["settings"])
    return dump(dict(lock=sha(raw),challenge=scores,bothPass=scores["passes"] and lock["calibration"]["passes"]))


if __name__=="__main__":
    sys.stdout.buffer.write(run(sys.argv[1:]))
