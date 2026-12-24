"""Perception ends at a state and a set of observable citations. No personality features."""
import math
import numpy as np
from inputs import SIDES, STATES, OLD_SETTINGS, require, truth, state
from choice import make_event

# Row = true state, column = delivered state. Unknown, support, denial, dispute.
COST = np.array([[0,5,5,4], [1,0,6,2], [1,6,0,2], [2,10,10,0]], dtype=float)
UNIFORM = 1 - np.eye(4)
TEMPS = np.linspace(0.5, 8.0, 151)
DRAWS = 1000


def softmax(x):
    e = np.exp(x - np.max(x, axis=-1, keepdims=True))
    return e / e.sum(axis=-1, keepdims=True)


def adjusted(z, scales, t):
    p = softmax(z / t)
    # In the verified model, the output order is denial, support, neutral.
    p[...,2] += p[...,0] * (1-scales)
    p[...,0] *= scales
    return p


def features(p):
    # Inputs to the two set-level calibration fits, in support then denial order.
    best = p[...,[1,0]].max(axis=-2)
    x = np.clip(best, 1e-8, 1-1e-8)
    return np.clip(np.log(x/(1-x)), -12, 12) / 4


def logistic(z):
    return 1/(1+np.exp(-np.clip(z, -60, 60)))


def fit_sign(x, y):
    # Ridge-penalized binary log loss including intercept. Reject a negative slope.
    design = np.column_stack((np.ones(len(x)),x))
    for d in (design,design[:,:1]):
        coef = np.zeros(d.shape[1])
        eye = np.eye(len(coef))
        for _ in range(40):
            p = logistic(d @ coef)
            grad = d.T @ (p-y) + coef
            h = (d.T * (p*(1-p))) @ d + eye
            delta = np.linalg.solve(h,grad)
            coef -= delta / max(1., float(np.max(abs(delta))))
            if np.max(abs(delta)) < 1e-10:
                break
        require(np.max(abs(grad)) < 1e-7, "Calibration did not converge")
        if len(coef) == 1:
            return [float(coef[0]),0.]
        if coef[1] >= 0:
            return coef.tolist()


def arrays(raw):
    return (np.array([[x["z"] for x in row] for row in raw.values()]),
            np.array([[x["scale"] for x in row] for row in raw.values()]))


def training(raw, labels):
    require(set(raw)==set(labels), "Missing questions")
    z, scales = arrays(raw)
    targets = np.array([["CEN".index(labels[q][x["id"]]) for x in row] for q,row in raw.items()])
    signs = np.array([[s in truth(labels[q]) for s in SIDES] for q in raw], dtype=float)
    losses, design = [], []
    for t in TEMPS:
        p = softmax(z/t)
        losses.append(-np.log(np.take_along_axis(p,targets[...,None],axis=-1)).mean(axis=(1,2)))
        design.append([features(adjusted(z,scales,t)), features(p)])
    return np.array(losses), np.array(design), signs


def fit(data, idx, both=True):
    losses, x, y = data
    ti = int(np.argmin(losses[:,idx].mean(axis=1)))
    settings = {"temperature":round(float(TEMPS[ti]), 2)}
    for arm,name in enumerate(["primary","noContext"] if both else ["primary"]):
        settings[name] = [fit_sign(x[ti,arm,idx,i], y[idx,i]) for i in range(2)]
    return settings


def boundary(coef, probability):
    # Inverse of the set fit, in units of the best adjusted receipt score.
    a,b = coef
    level = math.log(probability/(1-probability))
    if a-3*b >= level:
        return 0.0
    if a+3*b < level or b <= 0:
        return None
    return float(logistic(4*(level-a)/b))


def interval(values):
    finite = [v for v in values if v is not None]
    return {"unreachable":len(values)-len(finite),
            "conditionalPercentiles":np.round(np.percentile(finite,[2.5,50,97.5]),7).tolist() if finite else []}


def calibrate(raw, labels):
    data = training(raw, labels)
    ids = list(raw)
    families = {}
    for i,q in enumerate(ids):
        families.setdefault(q.split("_")[0], []).append(i)
    require(len(families)==24 and all(len(f)==2 for f in families.values()), "Paired families required")
    units = np.array(list(families.values()))
    settings = fit(data,np.arange(len(ids)))
    rng = np.random.default_rng(42891)
    draws = [fit(data,units[s].ravel(),False) for s in rng.integers(0,24,(DRAWS,24))]
    report = {"draws":DRAWS, "temperature":interval([d["temperature"] for d in draws])}
    # At zero opposing probability, calling a side costs 5*(1-p), abstaining costs p.
    # With one side certain, dispute wins over abstention when 2*(1-p) < 1+p.
    for i,side in enumerate(SIDES):
        report[side] = {}
        for name,level in [("otherAbsent",5/6),("otherCertain",1/3)]:
            report[side][name] = {"boundary":boundary(settings["primary"][i],level),
                                   **interval([boundary(d["primary"][i],level) for d in draws])}
    return settings, report


def decide(probabilities, refs, costs=COST):
    e,c = probabilities
    require(all(math.isfinite(p) and 0<=p<=1 for p in (e,c)), "Invalid side probability")
    # Independence is a modelling assumption, not a statement about the sources.
    posterior = [(1-e)*(1-c), e*(1-c), (1-e)*c, e*c]
    risk = np.array(posterior) @ costs
    allowed = [0]
    if refs.get("support"):
        allowed.append(1)
    if refs.get("denial"):
        allowed.append(2)
    if len(allowed)==3 and refs["support"] != refs["denial"]:
        allowed.append(3)
    # Numerical ties prefer abstention, then a dispute, then column order.
    best = min(risk[i] for i in allowed)
    tied = [i for i in allowed if risk[i] <= best + 1e-12]
    action = 0 if 0 in tied else 3 if 3 in tied else tied[0]
    evidence = {s:refs[s] for i,s in enumerate(SIDES) if action & (1<<i)}
    return action, evidence, np.round(risk,6).tolist()


def inference(q, rows, settings, arm):
    z = np.array([r["z"] for r in rows])
    if arm == "v3":
        p = np.round(softmax(z),6)
        refs = {}
        for s,sign,k in zip(SIDES,("entailment","contradiction"),(1,0)):
            choices = [j for j,r in enumerate(rows) if not r["oldExcluded"] and p[j,k] >= OLD_SETTINGS[sign]]
            if choices:
                refs[s] = rows[min(choices,key=lambda j:(-p[j,k],rows[j]["id"]))]["id"]
        return make_event("observer",q,STATES[state(refs)],refs), {}
    no_context = arm == "noContext"
    scales = np.array([1. if no_context else r["scale"] for r in rows])
    p = adjusted(z, scales, settings["temperature"])
    x = features(p)
    coefficients = settings["noContext" if no_context else "primary"]
    refs, probs = {}, []
    for i,(side,k) in enumerate(zip(SIDES,(1,0))):
        j = min(range(len(rows)),key=lambda j:(-p[j,k],rows[j]["id"]))
        a,b = coefficients[i]
        if p[j,k] > 0:
            refs[side] = rows[j]["id"]
            probs.append(float(logistic(a+b*x[i])))
        else:
            probs.append(0.)
    action, evidence, risk = decide(probs,refs,UNIFORM if arm=="uniform" else COST)
    return make_event("observer",q,STATES[action],evidence), {
        "best":refs, "sideProbabilities":np.round(probs,6).tolist(), "expectedCosts":risk}
