"""Ilya has said once that it looked right, and it killed. Now he brings a warning. Who knows about the first time?

GPT's idea after round 125, numbers and program by Claude. A page has failed. A repair for the same kind of thing is about to be
used by Mr X, a source that nobody understands warns of it, and Ilya has looked at the repair himself. It looks right to him or it
doesn't. He keeps quiet, or he passes the warning on and says honestly how it looks to him.

Some kinds of thing are beyond everybody: they look right to every reader, and they fail more often. In the others a good reader sees
most faults and a poor one few. Nobody is told which kind this is, or how good Ilya is. Both men learn only from many earlier cases
what came of each message and each choice, separately for what they know:

    crash    that the page failed
    ilya     and that Ilya had approved it
    other    and that another scientist, as good or as poor as he, had approved it

Nothing in the program takes anything off for having been wrong or for shame. Outside canon, every number is assumed.
"""

import numpy as np

from sims.ilya_decides import OURS as BEFORE
from sims.ilya_decides import goes
from sims.it_reaches_mr_x import OURS as RACE

KNOWS = ("crash", "ilya", "other")
SAID = ("nothing", "looks_right", "looks_wrong")
OURS = {
    "beyond": 0.3,          # how many kinds of thing are beyond everybody
    "fails": 0.25,          # how often something of an ordinary kind does harm
    "fails_beyond": 0.6,    # and something of a kind that is beyond everybody
    "good": 0.5,            # how many scientists are good readers
    "reads": 0.9,           # how often a good one judges an ordinary thing rightly
    "reads_poor": 0.6,      # and a poor one
    "odd": 0.1,             # how often something beyond everybody looks wrong to somebody
    "own": 0.5,             # how much Mr X sees himself, in ordinary things
    "care": 5.0, "name": 1.0,   # what harm costs Ilya, and a wrong warning, also if he takes it back later
    "tries": 0.1, "rounds": 60, "cases": 6000,
}


def train(params, seeds, state):
    return state


def looks_wrong(rng, beyond, good, harmful, n):
    sees = np.where(good, n["reads"], n["reads_poor"])
    return rng.random(len(good)) < np.where(beyond, n["odd"], np.where(harmful, sees, 1 - sees))


def deal(rng, size, n, approved=None):
    """Cases in which a page has failed and somebody warns of the repair. With approved, only those that Ilya or the other had approved."""
    kept, have = [], 0
    while have < size:
        k = 6 * size
        beyond, ilya, other = rng.random(k) < n["beyond"], rng.random(k) < n["good"], rng.random(k) < n["good"]
        rate = np.where(beyond, n["fails_beyond"], n["fails"])
        failed, harmful = rng.random(k) < rate, rng.random(k) < rate
        by_ilya, by_other = (~looks_wrong(rng, beyond, who, failed, n) for who in (ilya, other))
        sees = rng.random(k) < BEFORE["sees"]
        warned = rng.random(k) < np.where(
            sees, np.where(harmful, BEFORE["right"], 1 - BEFORE["right"]), np.where(harmful, BEFORE["hit"], BEFORE["alarm"]))
        wrong = looks_wrong(rng, beyond, ilya, harmful, n)
        take = failed & (True if approved is None else {"ilya": by_ilya, "other": by_other}[approved])
        kept.append(np.stack([beyond, harmful, by_ilya, by_other, warned, wrong])[:, take])
        have += (take & warned).sum()
    d = dict(zip(("beyond", "harmful", "by_ilya", "by_other", "warned", "wrong"), np.concatenate(kept, 1), strict=True))
    m = len(d["harmful"])
    guess = np.clip(rng.beta(3.0, 12.0, m), 0.01, 0.9)
    odds = guess / (1 - guess) * np.exp(n["own"] * np.where(d["beyond"], 0, np.where(d["harmful"], 1, -1)))
    return {**d, "p": odds / (1 + odds), "g": RACE["prize"] * np.exp(rng.normal(0, 0.6, m)),
            "h": RACE["harm"] * np.exp(rng.normal(0, 0.4, m))}


def says(d, passes):
    return np.where(d["warned"] & passes, 1 + d["wrong"], 0)


def weigh(d, said, usual, where):
    """How much more often a repair did harm after a message of each kind than repairs do in general."""
    out = np.ones(3)
    for k in range(3):
        at = where & (said == k)
        out[k] = (d["harmful"][at].sum() + 0.5) / ((~d["harmful"][at]).sum() + 0.5) / usual
    return out


def uses(d, x, said, weight):
    """Does Mr X use it at once, by what he knows and hears?"""
    return goes(d, 3 * x + said, weight.reshape(-1))


def cost(d, passes, hasty, n):
    hurt = d["harmful"] * np.where(hasty, 1.0, 1 - RACE["tells"])
    return hurt, n["care"] * hurt + n["name"] * (passes & ~d["harmful"])


def settle(rng, n, silent=False):
    usual = n["beyond"] * n["fails_beyond"] + (1 - n["beyond"]) * n["fails"]
    usual /= 1 - usual
    weight, passes = np.ones((3, 3)), np.ones((2, 2)) * (not silent)   # by what Ilya knows, and how it looks to him
    worth, seen = np.zeros((2, 2, 2)), np.zeros((2, 2, 2))
    for i in range(n["rounds"]):
        d = deal(rng, n["cases"], n)
        m = len(d["harmful"])
        knows = d["by_ilya"] & (rng.random(m) < 0.5)
        x = np.where(d["by_ilya"] & (rng.random(m) < 0.5), 1, 0)   # half of the Mr Xs know
        act = passes[knows.astype(int), d["wrong"].astype(int)] > 0
        if not silent:
            act = np.where(rng.random(m) < n["tries"], rng.random(m) < 0.5, act)
        said = says(d, act)
        _, price = cost(d, act, uses(d, x, said, weight), n)
        step = 1 / (1 + i / 4)
        for k, where in enumerate((np.ones(m, bool), d["by_ilya"], d["by_other"])):
            weight[k] = np.exp((1 - step) * np.log(weight[k]) + step * np.log(weigh(d, said, usual, where)))
        if silent:
            continue
        for k in range(2):
            for look in range(2):
                for a in range(2):
                    at = d["warned"] & (knows == k) & (d["wrong"] == look) & (act == a)
                    worth[k, look, a] = 0.9 * worth[k, look, a] + price[at].sum()
                    seen[k, look, a] = 0.9 * seen[k, look, a] + at.sum()
        mean = np.round(worth / np.maximum(seen, 1), 9)
        passes = (mean[..., 1] < mean[..., 0]).astype(float)
    return passes, weight


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng, out = np.random.default_rng([126, seed]), {}
    passes, weight = settle(rng, n)
    d = deal(rng, 20000, n, "ilya")
    d = {k: v[d["warned"]] for k, v in d.items()}
    m = len(d["harmful"])
    free = goes(d, np.zeros(m, int), np.ones(1))
    for x, name in enumerate(KNOWS):
        for s, word in enumerate(SAID):
            out[f"stops_{name}_{word}"] = 100 * (1 - uses(d, np.full(m, x), np.full(m, s), weight)[free].mean())
            out[f"weight_{name}_{word}"] = weight[x, s]
    for i, he in enumerate(("unaware", "aware")):
        for look, word in enumerate(SAID[1:]):
            out[f"passes_{he}_{word}"] = 100.0 * passes[i, look]
        act = passes[i, d["wrong"].astype(int)] > 0
        for x, name in enumerate(KNOWS[:2]):
            hasty = uses(d, np.full(m, x), says(d, act), weight)
            hurt, price = cost(d, act, hasty, n)
            out[f"harm_{he}_{name}"], out[f"cost_{he}_{name}"] = 100 * hurt.mean(), 100 * price.mean()
    out["looked_right"] = 100 * (~d["wrong"]).mean()
    out["harmful"], out["harmful_if_right"] = 100 * d["harmful"].mean(), 100 * d["harmful"][~d["wrong"]].mean()
    out["fear"] = out["stops_ilya_looks_right"] - out["stops_crash_looks_right"]
    out["other_fear"] = out["stops_other_looks_right"] - out["stops_crash_looks_right"]
    out["blame"] = out["stops_other_looks_wrong"] - out["stops_ilya_looks_wrong"]
    out["calm_over_doubt"] = out["stops_ilya_looks_right"] - out["stops_ilya_looks_wrong"]
    out["calm_over_doubt_before"] = out["stops_crash_looks_right"] - out["stops_crash_looks_wrong"]
    out["he_learns"] = out["harm_unaware_crash"] - out["harm_aware_crash"]
    out["mr_x_learns"] = out["harm_unaware_crash"] - out["harm_unaware_ilya"]
    return {k: float(v) for k, v in out.items()}
