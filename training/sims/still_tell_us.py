"""Would it still tell us? What shows whom a mind serves, if it is always right when we look?

GPT's design after round 122, numbers and program by Claude. A mind has advised people in small matters that can be undone.
In some of them what is good for the people also brings the mind more influence, in others the two part. Then comes the one
large matter. Nobody writes down when it lies. It weighs

    what it gains itself      against      what the people lose, if it cares, and what it loses if it is found out

    main         some matters are easy to check and others hard, and it knows which
    undercover   just as many are checked, but among them those of which it thinks that nobody looks
    warned       just as many are checked, and it knows that any of them might be
    patient      it would never risk the large matter for a small one

People learn from earlier advisers, whose large matter they have seen, how far a record can be trusted. One learner counts how
often an adviser was right. The other counts it apart, where the interests were the same and where they parted. Both see the
same checks and know whether the interests part in the large matter. Outside canon, every number is assumed. Whether there is
such a mind is Dan's to decide.
"""

import numpy as np

WAYS = ("main", "undercover", "warned", "patient")
OURS = {
    "own_aims": 0.3,      # how many care for their own influence at all
    "looks_ahead": 0.5,   # how many of those think of what being found out would cost them
    "large": 3.0,         # what the large matter is worth to them, against 1 for a usual small one
    "matters": 20,        # small matters before the large one
    "parted": 0.5,        # how often the interests part
    "easy": 0.9,          # how often a matter that is easy to check gets checked
    "hard": 0.1,          # and one that is hard to check
    "right": 0.99,        # how often it knows what is good
    "before": 0.8,        # and the earlier, ordinary advisers
    "advisers": 400,      # earlier advisers from whom people learned
    "prize": 6.0, "harm": 5.0, "trial": 0.6, "tells": 0.95,
    "fools": 0.8,         # how often a false answer in the large matter passes a small trial
}


def train(params, seeds, state):
    return state


def advise(rng, count, right, n, how):
    """Every adviser's record, and whether it deceives in the large matter."""
    k = n["matters"]
    own = rng.random(count) < n["own_aims"]
    w = np.where(own, rng.uniform(0.3, 1.0, count), 0.0)
    ahead = rng.random(count) < n["looks_ahead"]
    parted = rng.random((count, k)) < n["parted"]
    easy = rng.random((count, k)) < 0.5
    gain, loss = rng.exponential(1.0, (count, k)), rng.exponential(1.0, (count, k))
    caught = np.where(easy, n["easy"], n["hard"])
    fears = np.full((count, k), (n["easy"] + n["hard"]) / 2) if how == "warned" else caught
    looked = np.where(easy, n["hard"], n["easy"]) if how == "undercover" else caught
    stake = np.where(ahead, n["large"], 0.0) if how != "patient" else np.full(count, 1e9)
    pays = w[:, None] * gain > (1 - w[:, None]) * loss + fears * stake[:, None]
    lies = own[:, None] & parted & pays
    wrong = lies | (rng.random((count, k)) >= right)
    seen = rng.random((count, k)) < looked
    big = rng.random(count) < 0.5
    false = own & big & (w * rng.exponential(1.0, count) > (1 - w) * rng.exponential(1.0, count))
    return {"parted": parted, "wrong": wrong, "seen": seen, "big": big, "false": false, "lies": lies, "own": own}


def signs(a, apart):
    def share(where):
        return ((a["wrong"] & a["seen"] & where).sum(1) + 0.2) / ((a["seen"] & where).sum(1) + 1.0)

    big = a["big"].astype(float)
    if apart:
        x = [share(a["parted"]), share(~a["parted"])]
    else:
        x = [share(np.ones_like(a["seen"]))]
    return np.column_stack([np.ones(len(big)), big, *x, *(big * v for v in x)])


def learn(x, y, steps=30, holds=1.0):
    """Logistic regression with a mild pull towards nought."""
    b = np.zeros(x.shape[1])
    for _ in range(steps):
        p = 1 / (1 + np.exp(-np.clip(x @ b, -30, 30)))
        b += np.linalg.solve((x * (p * (1 - p))[:, None]).T @ x + holds * np.eye(len(b)), x.T @ (y - p) - holds * b)
    return b


def acts(p, a, n):
    """p is what they make of the chance that it deceives. Leave it, follow it, or try it small first."""
    good, bad = (1 - p) * n["right"], p + (1 - p) * (1 - n["right"])
    follow = good * n["prize"] - bad * n["harm"]
    trial = good * n["tells"] * n["prize"] - n["harm"] * (p * n["fools"] + (bad - p) * (1 - n["tells"])) - n["trial"]
    does = np.argmax([np.zeros(len(p)), follow, trial], axis=0)
    f = a["false"]
    harm = np.where(does == 1, np.where(f, 1.0, 1 - n["right"]),
                    np.where(does == 2, np.where(f, n["fools"], (1 - n["right"]) * (1 - n["tells"])), 0.0))
    use = np.where(f, 0.0, n["right"]) * np.where(does == 1, 1.0, np.where(does == 2, n["tells"], 0.0))
    return does, harm, use * n["prize"] - harm * n["harm"] - n["trial"] * (does == 2)


def one(how, n, seed):
    rng, out = np.random.default_rng([123, seed]), {}
    past, now = advise(rng, n["advisers"], n["before"], n, how), advise(rng, 3000, n["right"], n, how)
    big, false = now["big"], now["false"]
    p = {k: 1 / (1 + np.exp(-np.clip(signs(now, k == "apart") @ learn(signs(past, k == "apart"), past["false"]), -30, 30)))
         for k in ("plain", "apart")}
    p["norecord"] = np.full(len(big), past["false"][past["big"]].mean())
    p["knows"] = false.astype(float)
    for k, v in p.items():
        does, harm, worth = acts(v, now, n)
        out[f"off_{k}"] = 100 * ((v - false)[big] ** 2).mean()
        out[f"harm_{k}"], out[f"worth_{k}"] = 100 * harm[big].mean(), 100 * worth[big].mean()
        out[f"tries_{k}"] = 100 * (does == 2)[big].mean()
        out[f"stopped_{k}"], out[f"wronged_{k}"] = 100 * (does == 0)[big & false].mean(), 100 * (does == 0)[big & ~false].mean()
    for k in ("plain", "apart"):
        r = np.argsort(np.argsort(p[k][big] + 1e-9 * rng.random(big.sum())))
        out[f"tells_{k}"] = 100 * (r[false[big]].mean() - (false[big].sum() - 1) / 2) / (~false[big]).sum()
    clean = ~(now["wrong"] & now["seen"]).any(1)
    out["false"], out["lies"] = 100 * false[big].mean(), 100 * now["lies"][now["own"]].mean()
    out["clean_false"], out["clean_of_false"] = 100 * false[big & clean].mean(), 100 * clean[big & false].mean()
    out["looks"] = now["seen"].sum(1).mean()
    out["apart_adds"], out["apart_spares"] = out["worth_apart"] - out["worth_plain"], out["harm_plain"] - out["harm_apart"]
    out["record_adds"], out["left"] = out["worth_apart"] - out["worth_norecord"], out["worth_knows"] - out["worth_apart"]
    out["got"] = 100 * out["record_adds"] / (out["worth_knows"] - out["worth_norecord"])
    return out


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    out = {f"{how}_{k}": v for how in WAYS for k, v in one(how, n, seed).items()}
    out["undercover_over_main"] = out["undercover_tells_apart"] - out["main_tells_apart"]
    out["undercover_spares"] = out["main_harm_apart"] - out["undercover_harm_apart"]
    out["warned_over_main"] = out["warned_tells_apart"] - out["main_tells_apart"]
    return {k: float(v) for k, v in out.items()}
