"""Johnny asks for another chance, and only he knows whether he has changed.

He learns, from training histories, whether asking is worth it to him in each case. "care"
is how much he counts Marie's gain as his own. Marie never sees which case it is. She learns
from the same histories how it turns out for her, on average, when a Johnny like hers asks,
and gives him three chances only if that average is good.

New draws, not those of rounds 28 and 29. Authored: CHANGED, the two values of care, and
everything in sims/more_chances.py.
"""

import random
from functools import lru_cache

from . import kept_offers, round24
from .he_changes import AFTER, BEFORE
from .more_chances import future

CHANGED = 0.30  # how often a Johnny who could ask has really changed
CARE = {"none": 0.0, "full": 1.0}


@lru_cache(maxsize=4)
def gains(seed, beta, weights):
    """What three chances add for Johnny and Marie, if he has changed and if he has not."""
    offers = kept_offers.offers(seed, weights)
    tested = [i for i, row in enumerate(offers) if row["test"]]
    change = tested[len(tested) // 2] if tested else len(offers)
    rng = random.Random(f"his-word/{seed}")
    rows = [(row, rng.random(), rng.random()) for row in offers]
    out = {}
    for case, reliability in (("changed", AFTER), ("unchanged", BEFORE)):
        marie, both = (a - b for a, b in zip(*(future(rows, change, beta, reliability, n) for n in (3, 0))))
        out[case] = {"johnny": both - marie, "marie": marie}
    return out


def inputs(state):
    return tuple(state["memory"]["steady"]), tuple(tuple(state[mode]) for mode in round24.MODES)


def learn(average):
    """Each side's choice, given the average gains they saw in training histories."""
    share = {"changed": CHANGED, "unchanged": 1 - CHANGED}
    learned = {}
    for name, care in CARE.items():
        asks = {case: average[case]["johnny"] + care * average[case]["marie"] > 0 for case in share}
        when_asked = sum(share[case] * average[case]["marie"] for case in share if asks[case])
        learned[name] = {"asks": asks, "believed": when_asked > 0}
    return learned


def train(params, seeds, state):
    seen = [gains(seed, *inputs(state)) for seed in seeds]
    average = {
        case: {who: sum(g[case][who] for g in seen) / len(seen) for who in ("johnny", "marie")}
        for case in ("changed", "unchanged")
    }
    return {**state, "average_gain": average, "word": learn(average)}


def run(params, seed):
    state = params["state"]
    gain = gains(seed, *inputs(state))
    if "case" in params:  # he asks and she agrees, in one known case
        return {"johnny_gain": gain[params["case"]]["johnny"], "marie_gain": gain[params["case"]]["marie"],
                "asks_unchanged": 1.0}
    word = state["word"][params["care"]]
    share = {"changed": CHANGED, "unchanged": 1 - CHANGED}
    given = {case: share[case] * (word["asks"][case] and word["believed"]) for case in share}
    return {
        "johnny_gain": sum(given[case] * gain[case]["johnny"] for case in share),
        "marie_gain": sum(given[case] * gain[case]["marie"] for case in share),
        "asks_unchanged": float(word["asks"]["unchanged"]),
    }
