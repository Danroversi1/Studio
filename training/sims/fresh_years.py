"""Rounds 27 to 30 again, on years nobody has seen, with a dial on each authored number.

A history number such as 1041001 means couple 41001 living through new years. Who they are
and their first 560 days stay as in round 24. Everything after that is drawn again: the
calendar, moods, interruptions, answers, how reliable Johnny is and whether he turns up.
What was learned earlier is used unchanged.

These are new years, not new couples. The code that created the couples (rounds 12 and 13)
is missing, so all 600 have been used, 300 for training and 300 for scoring.

"dial" changes one authored number at a time. Averages that Johnny and Marie learned from
training histories are learned again under the changed number. What Marie learned in round 27
about kept and missed offers is not.
"""

import json
from contextlib import contextmanager
from functools import lru_cache

from . import he_changes, his_word, kept_offers, more_chances, round24

SPACING = 1_000_000
ORIGINAL = round24.engine
ROUNDS = {"r27": kept_offers, "r28": he_changes, "r29": more_chances, "r30": his_word}
DIALS = {
    "chance_he_changed": lambda v: {"CHANGED": v},
    "wait_costs_marie": lambda v: {"WAITED": (kept_offers.WAITED[0], v)},
    "keeps_before": lambda v: {"BEFORE": v},
    "keeps_after": lambda v: {"AFTER": v},
}


@lru_cache(maxsize=1)
def fresh_engine():
    import numpy as np

    policy, rows, prior = ORIGINAL()

    class Rows:
        def __getitem__(self, seed):
            years, couple = divmod(seed, SPACING)
            if years and couple % 2 == 0:
                raise ValueError(f"Couple {couple} was used for training")
            return {**rows[couple], "years": years}

    class Policy:
        def __getattr__(self, name):
            return getattr(policy, name)

        def build(self, row, prior):
            years = row["years"]
            if not years:
                return policy.build(row, prior)
            draw = np.random.default_rng
            np.random.default_rng = lambda key: draw([*key, years])
            try:
                return policy.build(row, prior)
            finally:
                np.random.default_rng = draw

    return Policy(), Rows(), prior


@contextmanager
def setting(dial=None):
    """Use the fresh years, and one changed number, for as long as this block lasts."""
    values = DIALS[dial[0]](dial[1]) if dial else {}
    changed = [(round24, "engine", fresh_engine)] + [
        (module, name, value) for module in ROUNDS.values() for name, value in values.items() if hasattr(module, name)
    ]
    before = [(module, name, getattr(module, name)) for module, name, _ in changed]
    # These remember results that depend on the numbers above. The offers themselves do not.
    clear = (he_changes.timeline, more_chances.futures, his_word.gains)
    try:
        for module, name, value in changed:
            setattr(module, name, value)
        for cached in clear:
            cached.cache_clear()
        yield
    finally:
        for module, name, value in before:
            setattr(module, name, value)
        for cached in clear:
            cached.cache_clear()


def key(dial):
    return json.dumps(dial)


def train(params, seeds, state):
    """Nothing new for the main test. For each dial, repeat round 30's averages under it."""
    dials = [[name, value] for name, values in params["dials"].items() for value in values]
    totals = {}
    for seed in seeds:
        for dial in dials:
            with setting(dial):
                gain = his_word.gains(seed, *his_word.inputs(state))
            total = totals.setdefault(key(dial), {case: dict.fromkeys(gain[case], 0.0) for case in gain})
            for case in gain:
                for who in gain[case]:
                    total[case][who] += gain[case][who] / len(seeds)
    return {**state, "average_gain_under": totals}


def run(params, seed):
    params = dict(params)
    module, dial, care = ROUNDS[params.pop("round")], params.pop("dial", None), params.pop("care_level", None)
    with setting(dial):
        if module is his_word and (dial or care is not None):
            state = params["state"]
            average = state["average_gain_under"][key(dial)] if dial else state["average_gain"]
            if care is not None:
                his_word.CARE["dialled"] = care
                params["care"] = "dialled"
            try:
                params["state"] = {**state, "word": his_word.learn(average)}
            finally:
                his_word.CARE.pop("dialled", None)
        return module.run(params, seed)
