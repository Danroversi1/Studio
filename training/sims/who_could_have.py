"""One warning, one chain: Johnny, Ilya, Armand, Mr X. Who could have stopped the second accident?

Claude's design, joining rounds 126 and 127 for Dan's question of what happens as the page climbs. A page has failed, and Ilya had
approved it. Mr X is about to use a repair. A source that nobody understands warns of it.

    Johnny   tells Ilya that it was the page he had approved, or spares him
    Ilya     passes the warning on and says how the repair looks to him, or keeps quiet (as he learned to in round 126)
    Armand   hears what Ilya says. He races, or steps back so that Mr X sees it (he chooses as in round 127, without promises)
    Mr X     hears it too, may know of Ilya's approval, and leaves the repair, uses it at once or tries it small first

First every step is set by hand, in all combinations, to see what each is worth. Then they choose for themselves, and only Johnny's
sentence is set. Only harm done by Mr X is counted. Outside canon, every number is assumed.
"""

import itertools

import numpy as np

from sims import stand_down, wrong_before
from sims.it_reaches_mr_x import OURS as RACE

OURS = {"care_armand": 2.5, "rounds_race": 60}


def train(params, seeds, state):
    return state


def believes(guess, weight):
    odds = guess / (1 - guess) * weight
    return odds / (1 + odds)


def does(p, g, h, deeds):
    return np.argmax(np.round(stand_down.mr_x((p, g, h), deeds), 9), 0)


SEEN = np.array([0.0, 0.0, 0.0, 1.0])


def race(x, a, n):
    """Armands and Mr Xs who heard the same settle: who steps back, and what Mr X expects of one who doesn't."""
    races, waits = np.array([0.05, 0.25, 0.7, 0.0]), 0.0
    after = does(*x, SEEN)
    share = lambda act: np.bincount(act, minlength=3) / len(act)
    acts = np.stack([share(does(*x, races)), np.zeros(3), share(after)])
    harm = np.array([stand_down.hurts(x[0], does(*x, races)).mean(), 0.0, stand_down.hurts(x[0], after).mean()])
    m = {**stand_down.OURS, "care": n["care_armand"]}
    for i in range(n["rounds_race"]):
        step = 1 / (1 + i / 4)
        v = np.round(stand_down.armand(a, acts, harm, m), 9)[[0, 1, 2, 7]]
        best = np.argmax(v, 0)
        waits += step * ((best == 3).mean() - waits)
        stay = np.bincount(best[best < 3], minlength=3) + 0.01
        races += step * (np.append(stay / stay.sum(), 0) - races)
        now = does(*x, races)
        acts[0] += step * (share(now) - acts[0])
        harm[0] += step * (stand_down.hurts(x[0], now).mean() - harm[0])
    return races, waits


def run(params, seed):
    n = {**wrong_before.OURS, **OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng, out = np.random.default_rng([128, seed]), {}
    passes, weight = wrong_before.settle(rng, n)
    d = wrong_before.deal(rng, 12000, n, "ilya")
    d = {k: v[d["warned"]] for k, v in d.items()}
    m = len(d["p"])
    guess = np.clip(rng.beta(3.0, 12.0, m), 0.01, 0.9)
    ga, ha = RACE["prize"] * np.exp(rng.normal(0, 0.6, m)), RACE["harm"] * np.exp(rng.normal(0, 0.4, m))
    hurts = np.array([0.0, 1.0, 1 - RACE["tells"]])
    # for each thing that can be said and known: how likely harm is if Armand races, if he steps back, and how many do
    harm, steps = np.empty((2, 3, 2, m)), np.empty((2, 3))
    for knows, said in itertools.product(range(2), range(3)):
        x = (believes(d["p"], weight[knows, said]), d["g"], d["h"])
        races, steps[knows, said] = race(x, (believes(guess, weight[knows, said]), ga, ha), n)
        for w, deeds in enumerate((races, SEEN)):
            harm[knows, said, w] = 100 * d["harmful"] * hurts[does(*x, deeds)]
    looks, all_ = 1 + d["wrong"].astype(int), np.arange(m)

    def ends(said, knows, waits=None):
        w = steps[knows, said] if waits is None else waits
        return ((1 - w) * harm[knows, said, 0, all_] + w * harm[knows, said, 1, all_]).mean()

    # set by hand
    table = {}
    for s, k, w in itertools.product((0, 1), repeat=3):
        table[s, k, w] = out[f"harm_{'speaks' if s else 'quiet'}_{'knows' if k else 'unaware'}_{'waits' if w else 'races'}"] = ends(
            looks * s, k, w)
    for i, who in enumerate(("ilya", "approval", "armand")):
        gains = []
        for order in itertools.permutations(range(3)):
            before = tuple(int(order.index(j) < order.index(i)) for j in range(3))
            after = tuple(1 if j == i else before[j] for j in range(3))
            gains.append(table[before] - table[after])
        out[f"share_{who}"] = float(np.mean(gains))
        first = tuple(int(j == i) for j in range(3))
        out[f"alone_{who}"] = table[0, 0, 0] - table[first]
        out[f"last_{who}"] = table[tuple(int(j != i) for j in range(3))] - table[1, 1, 1]
    # by themselves
    for told, name in enumerate(("spared", "told")):
        said = np.where(passes[told, d["wrong"].astype(int)] > 0, looks, 0)
        out[f"speaks_{name}"] = 100 * (said > 0).mean()
        for k, x in enumerate(("unaware", "knows")):
            out[f"chain_{name}_{x}"], out[f"armand_waits_{name}_{x}"] = ends(said, k), 100 * steps[k, said].mean()
    out["johnny_spares"] = out["chain_spared_unaware"] - out["chain_told_unaware"]
    out["armand_moved"] = out["armand_waits_told_unaware"] - out["armand_waits_spared_unaware"]
    out["best_left"] = out["harm_speaks_knows_waits"]
    return {k: float(v) for k, v in out.items()}
