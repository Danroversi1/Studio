"""Four evidence states, with one learned interaction for an opposing pair."""
from itertools import product
import numpy as np
from pairs import STATES, SIDES, actions, require
from decision import softmax

ARMS = ("product","priorOnly","rawPair","paired")
GRID = (0.001,0.01,0.1,1.,10.,100.)
FOLDS = 6
COVERAGE = .5


def logodds(p):
    p = np.clip(p,1e-9,1-1e-9)
    return float(np.clip(np.log(p/(1-p)),-12,12))


def vector(row,arm):
    e,c = map(logodds,row["strengths"])
    mutual = min(row["forward"],row["reverse"])
    if arm=="paired":
        mutual *= row["scale"]
    return [e,c,logodds(mutual)]


def design(x,arm):
    # Logits in state order U,S,C,D are 0, s, c, s+c+i. The dispute
    # participates in the joint likelihood, even when the references are weak.
    n = len(x)
    d = np.zeros((n,4,6))
    d[:,1,0],d[:,1,1] = 1,x[:,0]
    d[:,2,2],d[:,2,3] = 1,x[:,1]
    d[:,3,:] = d[:,1,:]+d[:,2,:]
    d[:,3,4],d[:,3,5] = 1,x[:,2]
    return d[:,:,:{"product":4,"priorOnly":5,"rawPair":6,"paired":6}[arm]]


def ceilings(beta,arm):
    # For fixed other terms, the odds of either marginal vary monotonically
    # with each affine logit. The extrema over the bounded box occur at corners.
    grid = np.array(list(product((-12.,12.),repeat=3)))
    p = softmax(design(grid,arm) @ beta)
    return maxima(p)


def maxima(p):
    return dict(support=float(max(p[:,1]+p[:,3])), denial=float(max(p[:,2]+p[:,3])),
                disputed=float(max(p[:,3])))


def objective(x,y,b,penalty):
    z = x @ b
    return (np.logaddexp.reduce(z,axis=1)-z[np.arange(len(y)),y]).sum()+.5*(penalty*b)@b


def fit(x,y,lam):
    require(set(y)==set(range(4)), "Training fold lacks an evidence state")
    b = np.zeros(x.shape[2])
    penalty = np.zeros_like(b)
    penalty[1::2] = lam
    target = np.eye(4)[y]
    for _ in range(80):
        p = softmax(x @ b)
        g = np.einsum("ij,ijk->k",p-target,x)+penalty*b
        if np.max(abs(g)) < 1e-7:
            return b
        centered = x-np.einsum("ij,ijk->ik",p,x)[:,None,:]
        m = (np.sqrt(p)[:,:,None]*centered).reshape(-1,len(b))
        step = np.linalg.solve(m.T@m+np.diag(penalty),g)
        loss = objective(x,y,b,penalty)
        for _ in range(40):
            if objective(x,y,b-step,penalty) <= loss-1e-4*(step@g)+1e-12:
                b -= step
                break
            step /= 2
    raise ValueError("Unconverged joint calibration")


def tune(x,y,groups):
    # Every question from an omitted scenario stays out of the fit.
    losses = []
    for lam in GRID:
        total = 0.
        for hold in np.unique(groups):
            test = groups==hold
            b = fit(x[~test],y[~test],lam)
            total += objective(x[test],y[test],b,np.zeros_like(b))
        losses.append(float(total/len(y)))
    return min(zip(losses,GRID), key=lambda a:(a[0],-a[1]))[1],losses


def crossfit(x,y,groups):
    result = np.empty((len(x),4))
    outer = []
    for hold in range(FOLDS):
        test = groups==hold
        require(test.sum()>0, "Missing held-out scenarios")
        lam,_ = tune(x[~test],y[~test],groups[~test])
        result[test] = softmax(x[test] @ fit(x[~test],y[~test],lam))
        outer.append(lam)
    return result,outer


def pick(p,row):
    candidates = actions(row)
    require(candidates, "No citable state")
    # Report the strongest feasible non-unknown state only if its calibrated
    # posterior clears the frozen cutoff. Preserve whole ties at the cutoff.
    k = max(candidates,key=lambda a:(p[a],a))
    return k,round(float(p[k]),10)


def cutoff(scores):
    k = int(np.ceil(COVERAGE*len(scores)))
    return sorted(scores,reverse=True)[k-1]


def train(rows,y,groups,arm):
    x = design(np.array([vector(r,arm) for r in rows]),arm)
    proba, outer = crossfit(x,y,groups)
    confidence = [pick(p,r)[1] for p,r in zip(proba,rows)]
    lam,losses = tune(x,y,groups)
    beta = fit(x,y,lam)
    return dict(lam=lam, slopesAndIntercepts=beta.tolist(), outerLambdas=outer, logLoss=losses,
                coverageCutoff=cutoff(confidence), boxCeilings=ceilings(beta,arm)), proba


def predict(rows,settings,arm):
    x = design(np.array([vector(r,arm) for r in rows]),arm)
    return softmax(x @ np.array(settings["slopesAndIntercepts"]))
