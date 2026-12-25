"""Johnny asks for another chance. How likely must it be that he has changed?

Round 28 showed that saying yes a few times pays when he has changed. Marie cannot know
that. Here both futures are played from the same past with the same draws, and each arm
weighs them by the chance that he has changed. Draws are new, not those of round 28.

Authored: everything in sims/he_changes.py, and that three yeses are the chance he gets.
"""

import random
from functools import lru_cache

from . import kept_offers, round24
from .he_changes import AFTER, BEFORE
from .kept_offers import FADE, WAITED, hope_of, says_yes


def train(params, seeds, state):
    return state


def future(rows, change, beta, reliability, chances):
    """Marie's and the pair's average value per 100 offers after he asks."""
    kept = missed = marie = both = 0.0
    for i, (row, answer, turn_up) in enumerate(rows):
        after = i >= change
        came = turn_up < (reliability if after else BEFORE)
        accepted = answer < says_yes(row["center"], hope_of(beta, kept, missed))
        if after and i < change + chances:
            accepted = True
        if accepted:
            kept, missed = FADE * kept + came, FADE * missed + (not came)
        if after:
            value = (row["good"] if came else WAITED) if accepted else (-0.01, -0.01)
            marie += value[1]
            both += sum(value)
    per = 100 / max(1, len(rows) - change)
    return per * marie, per * both


@lru_cache(maxsize=4)
def futures(seed, beta, weights):
    offers = kept_offers.offers(seed, weights)
    tested = [i for i, row in enumerate(offers) if row["test"]]
    change = tested[len(tested) // 2] if tested else len(offers)
    rng = random.Random(f"more-chances/{seed}")
    rows = [(row, rng.random(), rng.random()) for row in offers]
    return {
        (changed, chances): future(rows, change, beta, AFTER if changed else BEFORE, chances)
        for changed in (True, False) for chances in (0, 3)
    }


def run(params, seed):
    state, p = params["state"], params["chance_he_changed"]
    played = futures(seed, tuple(state["memory"]["steady"]), tuple(tuple(state[m]) for m in round24.MODES))
    gain = {
        changed: [a - b for a, b in zip(played[changed, 3], played[changed, 0])] for changed in (True, False)
    }
    return {
        "marie_gain": p * gain[True][0] + (1 - p) * gain[False][0],
        "both_gain": p * gain[True][1] + (1 - p) * gain[False][1],
    }
