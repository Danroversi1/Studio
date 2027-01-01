"""Johnny becomes dependable. How long does Marie's caution hide it from her?

Uses the round 24 engine and what Marie learned in round 27, unchanged. Until a day halfway
through the scored years Johnny keeps two accepted offers in five. From then on he keeps
nineteen in twenty. Nobody tells Marie. She finds out that he came only when she says yes.

Her sense of what a kept or missed offer means was learned in a world where people do not
change. That is an assumption about her, chosen on purpose.

Authored: BEFORE, AFTER, the day of the change, KNOWS, and everything in sims/kept_offers.py.
"""

import random
from functools import lru_cache

from . import kept_offers, round24
from .kept_offers import FADE, WAITED, hope_of, says_yes

BEFORE, AFTER = 0.40, 0.95
KNOWS = 0.75  # she "knows" once she thinks he is at least this likely to come


@lru_cache(maxsize=8)
def timeline(seed, weights):
    """Offers in order, with one shared draw each for her answer and for his turning up."""
    rows = kept_offers.offers(seed, weights)
    tested = [i for i, row in enumerate(rows) if row["test"]]
    change = tested[len(tested) // 2] if tested else len(rows)
    rng = random.Random(f"he-changes/{seed}")
    return [(row, rng.random(), rng.random()) for row in rows], change


def train(params, seeds, state):
    """Nothing new is learned across histories: this round carries round 27 forward."""
    return state


def run(params, seed):
    state = params["state"]
    beta = state["memory"]["steady"]
    rows, change = timeline(seed, tuple(tuple(state[mode]) for mode in round24.MODES))
    kept = missed = 0.0
    leaps = params["leaps"]
    n = len(rows) - change
    delay, said_yes, turned_down, marie, both, hope = None, 0, 0, 0.0, 0.0, hope_of(beta, 0, 0)
    for i, (row, answer, turn_up) in enumerate(rows):
        after = i >= change
        came = turn_up < (AFTER if after and params["changes"] else BEFORE)
        hope = hope_of(beta, kept, missed)
        accepted = answer < says_yes(row["center"], hope)
        if after:
            if delay is None and hope >= KNOWS:
                delay = i - change
            if leaps:
                accepted, leaps = True, leaps - 1
            said_yes += accepted
            turned_down += came and not accepted
            value = (row["good"] if came else WAITED) if accepted else (-0.01, -0.01)
            marie += value[1]
            both += sum(value)
        if accepted or params["sees_all"]:
            kept, missed = FADE * kept + came, FADE * missed + (not came)
    per = 100 / max(1, n)
    return {
        "offers_after": n,
        "offers_until_she_knows": n if delay is None else delay,
        "never_knows": float(delay is None),
        "final_hope": 100 * hope_of(beta, kept, missed),
        "yes": per * said_yes,
        "turned_down_though_he_would_come": per * turned_down,
        "marie_value": per * marie,
        "both_value": per * both,
    }
