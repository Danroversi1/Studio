"""Runs the original round 24 engine, unmodified, inside this loop.

The engine is private: unpack Emergence-Round-24-Replay.zip into training/private/round24.
It was written for CPython 3.12 and NumPy 2.3.5:

    uv run --no-project --python 3.12 --with numpy==2.3.5 python -m trainloop verify r24-lineage

Training uses histories with even numbers. Scores use odd ones, which the shared model never saw.
"""

import sys
from functools import lru_cache
from pathlib import Path

HOME = Path(__file__).resolve().parent.parent / "private/round24/Orbit24/home"
MODES = ("full", "bare", "hidden")


@lru_cache(maxsize=1)
def engine():
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(HOME))
    import policy24

    policy24.verify_pins()
    rows, prior = policy24.getprior()
    return policy24, {row["seed"]: row for row in rows}, prior


def train(params, seeds, state):
    """Fit the shared repair policy. Returns plain numbers, so it can be saved and reloaded."""
    if state is not None:
        raise ValueError("Round 24 trains from scratch")
    policy, rows, prior = engine()
    totals = {}
    for seed in seeds:
        world = policy.build(rows[seed], prior)
        for mode in MODES:
            a, b = policy.training(world, mode)
            old = totals.get(mode, (0, 0))
            totals[mode] = old[0] + a, old[1] + b
    return {mode: policy.fit(pair, 12).tolist() for mode, pair in totals.items()}


@lru_cache(maxsize=8)
def _record(seed, weights):
    import numpy as np

    policy, rows, prior = engine()
    pool = {mode: np.array(w) for mode, w in zip(MODES, weights)}
    return policy.measure(policy.build(rows[seed], prior), pool)[0]


def run(params, seed):
    weights = tuple(tuple(params["state"][mode]) for mode in MODES)
    record = _record(seed, weights)
    choice = record["choices"][params["policy"]]
    return {
        "opportunities": record["test"],
        "value": choice["value"],
        "johnny_value": choice["johnny"],
        "marie_value": choice["marie"],
        "repeats": choice["same"],
        "switches": choice["change"],
        "rests": choice["rest"],
    }
