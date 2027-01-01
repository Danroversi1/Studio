"""A warning that nobody can explain lands on Ilya's desk. He can't understand it. What does he do with it?

GPT's idea after round 124, numbers and program by Claude. Mr X has a repair and will use it soon. Somebody unknown says that it
will do harm. Most such warnings mean little. A few come from a source that sees. Ilya can

    decline      say nothing to Mr X
    pass         pass it on at once and say that he doesn't know
    test         let the source foretell something that can be checked, and pass it on only if that comes true
    both         pass it on at once, test it as well, and tell Mr X how the test came out if he is still waiting

A test takes time, and Mr X may not wait. Ilya learns from earlier warnings what came of each, for each of three degrees of haste.
He cares about harm, he pays for a warning that was wrong with his name, and a test costs him work. The Mr Xs learn how often a
warning of each kind was right, so what Ilya does decides what his word is worth. Outside canon, every number is assumed.
"""

import numpy as np

from sims.it_reaches_mr_x import OURS as RACE
from sims.it_reaches_mr_x import worths

ACTS = ("decline", "pass", "test", "both")
SAID = ("nothing", "untested", "came_true", "failed")
OURS = {
    "harmful": 0.35,      # how often such a repair does harm
    "sees": 0.1,          # how many sources see
    "hit": 0.35,          # how often an ordinary source warns of something harmful
    "alarm": 0.2,         # and of something good
    "right": 0.99,        # how often a source that sees is right
    "luck": 0.3,          # how often an ordinary one foretells one thing rightly
    "things": 2,          # how many things have to come true
    "late": (0.1, 0.4, 0.8),  # how likely Mr X acts before the test is done, by haste
    "hurry": 1.0,         # and how much more or less haste there is in all of it
    "care": 5.0,          # what harm costs Ilya
    "name": 1.0,          # what a wrong warning costs him
    "work": 0.1,          # what a test costs him
    "tries": 0.1,         # how often he does something else, to learn
    "rounds": 60, "warnings": 4000,
    "armand": (0.05, 0.25, 0.7),  # what Mr X expects Armand to do: leave it, go at once, try it small
}


def train(params, seeds, state):
    return state


def deal(rng, size, n):
    """Warnings that reach Ilya, each with the Mr X who is about to use the repair."""
    harmful, sees, quiet = np.zeros(0, bool), np.zeros(0, bool), np.zeros(2)
    while len(harmful) < size:
        h, s = rng.random(size) < n["harmful"], rng.random(size) < n["sees"]
        warns = rng.random(size) < np.where(s, np.where(h, n["right"], 1 - n["right"]), np.where(h, n["hit"], n["alarm"]))
        harmful, sees = np.append(harmful, h[warns]), np.append(sees, s[warns])
        quiet += (h & ~warns).sum(), (~h & ~warns).sum()
    quiet *= size / len(harmful)     # repairs of which nobody warned: there Mr X hears nothing either
    harmful, sees = harmful[:size], sees[:size]
    haste = rng.integers(0, 3, size)
    true = rng.random((size, n["things"])) < np.where(sees, n["right"], n["luck"])[:, None]
    return {"harmful": harmful, "sees": sees, "haste": haste, "true": true.all(1),
            "quiet": quiet, "late": rng.random(size) < n["hurry"] * np.array(n["late"])[haste],
            "p": np.clip(rng.beta(3.0, 12.0, size), 0.01, 0.9),
            "g": RACE["prize"] * np.exp(rng.normal(0, 0.6, size)), "h": RACE["harm"] * np.exp(rng.normal(0, 0.4, size))}


def says(d, act):
    """What Mr X hears before he acts."""
    test = np.where(~d["late"] & d["true"], 2, 0)
    both = np.where(d["late"], 1, np.where(d["true"], 2, 3))
    return np.choose(act, [np.zeros(len(act), int), np.ones(len(act), int), test, both])


def goes(d, said, weight):
    """Does Mr X use it at once, if a message of this kind moves his odds of harm by this much?"""
    odds = d["p"] / (1 - d["p"]) * weight[said]
    other = np.tile(np.array(OURS["armand"])[:, None], (1, len(said)))
    v = np.round(worths(odds / (1 + odds), d["g"], d["h"], other, RACE), 9)
    return v[1] >= v[2]


def weigh(d, said):
    """How much more often a message of each kind came with something harmful than with something good."""
    def share(where, quiet):
        return np.array([((said == k) & where).sum() + 0.5 + quiet * (k == 0) for k in range(4)]) / (where.sum() + quiet + 2.0)

    return share(d["harmful"], d["quiet"][0]) / share(~d["harmful"], d["quiet"][1])


def costs(d, act, said, hasty, n):
    """What it costs Ilya. If Mr X tries it small, one harm in twenty slips through."""
    hurt = d["harmful"] * np.where(hasty, 1.0, 1 - RACE["tells"])
    warned = (said == 1) | (said == 2)
    return hurt, n["care"] * hurt + n["name"] * (warned & ~d["harmful"]) + n["work"] * (act >= 2)


def settle(rng, n, fixed=None):
    """Ilya learns by counting what came of each act, and the Mr Xs learn what his word is worth."""
    worth, seen = np.zeros((3, 4)), np.zeros((3, 4))
    weight, policy = np.ones(4), np.full(3, 1 if fixed is None else fixed)
    for _ in range(n["rounds"]):
        d = deal(rng, n["warnings"], n)
        act = policy[d["haste"]]
        if fixed is None:
            act = np.where(rng.random(len(act)) < n["tries"], rng.integers(0, 4, len(act)), act)
        said = says(d, act)
        _, cost = costs(d, act, said, goes(d, said, weight), n)
        weight = np.exp(0.7 * np.log(weight) + 0.3 * np.log(weigh(d, said)))
        if fixed is None:
            for u in range(3):
                for a in range(4):
                    k = (d["haste"] == u) & (act == a)
                    worth[u, a] = 0.8 * worth[u, a] + cost[k].sum()
                    seen[u, a] = 0.8 * seen[u, a] + k.sum()
            policy = np.argmin(np.round(worth / np.maximum(seen, 1), 9), 1)
    return policy, weight


def judge(d, policy, weight, n):
    act = policy[d["haste"]]
    said = says(d, act)
    hasty = goes(d, said, weight)
    hurt, cost = costs(d, act, said, hasty, n)
    return act, said, hasty, hurt, cost


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng, out = np.random.default_rng([125, seed]), {}
    ways = {"ilya": settle(rng, n), **{a: settle(rng, n, i) for i, a in enumerate(ACTS)}}
    d = deal(rng, 20000, n)
    for way, (policy, weight) in ways.items():
        _, said, hasty, hurt, cost = judge(d, policy, weight, n)
        out[f"harm_{way}"], out[f"cost_{way}"] = 100 * hurt.mean(), 100 * cost.mean()
        out[f"goes_{way}"] = 100 * hasty.mean()
        out[f"false_{way}"] = 100 * (((said == 1) | (said == 2)) & ~d["harmful"]).mean()
        out[f"good_kept_{way}"] = 100 * hasty[~d["harmful"]].mean()
        for k, name in enumerate(SAID):
            out[f"weight_{name}_{way}"] = weight[k]
    policy, weight = ways["ilya"]
    for i, a in enumerate(ACTS):
        for u, name in enumerate(("calm", "pressed", "rushed")):
            out[f"{a}_{name}"] = 100.0 * (policy[u] == i)
    base = judge(d, np.zeros(3, int), np.ones(4), n)[2]
    for k in (1, 2, 3):  # of the Mr Xs who would use it at once, how many hold back at each message, if Ilya always does both
        out[f"stops_{SAID[k]}"] = 100 * (1 - goes(d, np.full(len(base), k), ways["both"][1])[base].mean())
    out["true_share"] = 100 * d["harmful"].mean()
    out["test_spares"], out["pass_spares"] = (out["harm_decline"] - out[f"harm_{a}"] for a in ("test", "pass"))
    out["both_over_pass"] = out["harm_pass"] - out["harm_both"]
    out["ilya_spares"] = out["harm_decline"] - out["harm_ilya"]
    out["test_over_pass"] = out["harm_pass"] - out["harm_test"]
    return {k: float(v) for k, v in out.items()}
