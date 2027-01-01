"""Armand and Mr X race for the same thing, and both have been warned. Does Armand step back, so that Mr X can take his time?

GPT's idea after round 126, numbers and program by Claude. Each has a repair of his own, and each knows how likely his own does harm,
as well as anybody could. Whoever is first takes most of the prize. Before anybody moves, Armand can

    race      say nothing, and use his own at once, try it small first, or leave it
    promise   say that he will let Mr X go first, and then do whatever he likes. Mr X can't check it
    wait      let Mr X go first in a way that Mr X can see and he himself can't take back

Whoever waits may still try his own once Mr X is done, and gets little if Mr X was successful. Mr X then leaves it, uses it at once or
tries it small. He has learned from many such rivals what each of them did after such words. Armand has learned what Mr Xs do after
them. Nobody is made to keep his word, and nothing rewards Armand for waiting except what follows from it. How much the harm that
Mr X does weighs with Armand is ours. Outside canon, every number is assumed.
"""

import numpy as np

from sims.it_reaches_mr_x import OURS as RACE
from sims.it_reaches_mr_x import worths

# what Armand does: the words, and then the deed
PLANS = (("race", "leave"), ("race", "go"), ("race", "try"), ("promise", "leave"), ("promise", "go"), ("promise", "try"),
         ("promise", "wait"), ("wait", "wait"))
WORDS = ("race", "promise", "wait")
DEEDS = ("leave", "go", "try", "wait")
WORD = np.array([WORDS.index(w) for w, _ in PLANS])
DEED = np.array([DEEDS.index(d) for _, d in PLANS])
OURS = {
    "warned": 2.29,      # how much the warning raises the odds of harm (round 125: Ilya's bare word)
    "care": 2.5,         # what harm done by Mr X weighs with Armand. His own costs him about 5
    "word": 0.0,         # what a broken promise costs him
    "seen": True,        # does Mr X see that he waits?
    "tremble": 0.02,     # how many do something else, so that everybody knows what follows
    "pairs": 3000, "rounds": 150,
}


def train(params, seeds, state):
    return state


def side(rng, n):
    """Many Armands, or many Mr Xs."""
    p = np.clip(rng.beta(3.0, 12.0, n["pairs"]), 0.01, 0.9)
    odds = p / (1 - p) * n["warned"]
    return (odds / (1 + odds), RACE["prize"] * np.exp(rng.normal(0, 0.6, n["pairs"])),
            RACE["harm"] * np.exp(rng.normal(0, 0.4, n["pairs"])))


def passes(p):
    return (1 - p) * RACE["tells"]


def alone(p, g, h):
    """What it is worth to be the only one left: leave it, use it at once, or try it small."""
    return np.stack([0 * p, (1 - p) * g - p * h, passes(p) * g - p * (1 - RACE["tells"]) * h - RACE["trial"]])


def mr_x(x, deeds):
    """What each act is worth to Mr X if the rival leaves, goes, tries or waits this often."""
    p, g, h = x
    v = worths(p, g, h, np.tile(np.array([deeds[0] + deeds[3], deeds[1], deeds[2]])[:, None], (1, len(p))), RACE)
    behind = deeds[3] * RACE["rivalry"] * g * passes(p)       # whoever waits takes it if Mr X doesn't succeed
    return v - behind * np.stack([np.ones(len(p)), p, 1 - passes(p)])


def armand(a, acts, harm, n):
    """What each plan is worth to Armand. Acts: how often Mr X leaves, goes or tries after each word. Harm: how much he then does."""
    p, g, h = a
    out = np.empty((len(PLANS), len(p)))
    left = alone(p, g, h).max(0)
    late = np.maximum(alone(p, RACE["late"] * g, h)[[0, 2]].max(0), 0) - RACE["rivalry"] * g
    for i, (w, d) in enumerate(zip(WORD, DEED, strict=True)):
        if d == 3:
            wins = acts[w, 1] * (1 - p) + acts[w, 2] * passes(p)
            out[i] = wins * late + (1 - wins) * left
        else:
            out[i] = worths(p, g, h, np.tile(acts[w][:, None], (1, len(p))), RACE)[d]
        out[i] -= n["care"] * harm[w] + n["word"] * (w == 1 and d != 3)
    return out


def hurts(p, act):
    return p * np.array([0.0, 1.0, 1 - RACE["tells"]])[act]


def settle(x, a, n, plans):
    """Both sides answer what the others did, until it settles. Plans: those that Armand may choose from."""
    acts, harm, deeds = np.full((3, 3), 1 / 3), np.full(3, 0.2), np.tile([0.1, 0.3, 0.4, 0.2], (3, 1))
    allowed = np.isin(np.arange(len(PLANS)), plans)
    for i in range(n["rounds"]):
        step = 1 / (1 + i / 4)
        chosen = np.argmax(np.round(np.where(allowed[:, None], armand(a, acts, harm, n), -1e9), 9), 0)
        share = np.bincount(chosen, minlength=len(PLANS)) / len(chosen)
        share = (1 - n["tremble"]) * share + n["tremble"] * allowed / allowed.sum()
        for w in range(3):
            # if waiting can't be seen, Mr X hears nothing, as from those who race
            heard = WORD == w if n["seen"] or w == 1 else WORD != 1
            now = np.array([share[heard & (DEED == k)].sum() for k in range(4)])
            if now.sum() > 0:
                deeds[w] += step * (now / now.sum() - deeds[w])
            does = np.argmax(np.round(mr_x(x, deeds[w]), 9), 0)
            acts[w] += step * (np.bincount(does, minlength=3) / len(does) - acts[w])
            harm[w] += step * (hurts(x[0], does).mean() - harm[w])
    return acts, harm, deeds, chosen


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng, out = np.random.default_rng([127, seed]), {}
    x, a = side(rng, n), side(rng, n)
    for name, plans in (("free", range(8)), ("race", range(3)), ("talk", range(7)), ("must", [7])):
        acts, harm, deeds, chosen = settle(x, a, n, list(plans))
        word, deed = WORD[chosen], DEED[chosen]
        per = np.bincount(word, minlength=3) / len(word)
        out[f"harm_x_{name}"] = 100 * (per * harm).sum()
        last = np.argmax(alone(*a), 0)
        does = np.where(deed == 3, last, np.minimum(deed, 2))
        # whoever waited moves only if Mr X has left something
        moves = np.where(deed == 3, 1 - acts[word, 1] * (1 - a[0]) - acts[word, 2] * passes(a[0]), 1.0)
        out[f"harm_armand_{name}"] = 100 * (hurts(a[0], does) * moves).mean()
        out[f"harm_{name}"] = out[f"harm_x_{name}"] + out[f"harm_armand_{name}"]
        out[f"worth_{name}"] = armand(a, acts, harm, n)[chosen, np.arange(len(chosen))].mean()
        for k, w in enumerate(WORDS):
            out[f"says_{w}_{name}"], out[f"x_goes_{w}_{name}"] = 100 * per[k], 100 * acts[k, 1]
        out[f"waits_{name}"] = 100 * (deed == 3).mean()
        out[f"kept_{name}"] = 100 * deeds[1, 3]
        if name == "free":
            w = deed == 3
            top = a[1] >= np.quantile(a[1], 2 / 3)
            out["waits_top"], out["waits_low"] = 100 * w[top].mean(), 100 * w[a[1] <= np.quantile(a[1], 1 / 3)].mean()
            for label, v in (("fear", a[0]), ("prize", a[1])):
                out[f"{label}_if_waits"], out[f"{label}_if_not"] = (float(v[k].mean()) if k.any() else 0.0 for k in (w, ~w))
    out["free_spares"], out["talk_spares"], out["must_spares"] = (out["harm_race"] - out[f"harm_{k}"] for k in ("free", "talk", "must"))
    out["slows_x"] = out["x_goes_race_free"] - out["x_goes_wait_free"]
    out["promise_slows_x"] = out["x_goes_race_free"] - out["x_goes_promise_free"]
    return {k: float(v) for k, v in out.items()}
