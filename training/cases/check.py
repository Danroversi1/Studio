"""Compare where our chain loses a warning with where eight real organisations did: python -m cases.check

With "predict" it writes the model's answer, which is committed before the cases are coded.
"""

import json
import math
import random
import sys
from pathlib import Path

from sims.one_johnny import CHOICES, NUMBERS, PAST, WAIT, Work
from sims.the_chain import ACTS, LINKS, gumbel

HERE = Path(__file__).parent
SEEDS = range(67000, 67600)


def predict():
    lost, source = 0, 0
    for seed in SEEDS:
        rng = random.Random(f"cases/{seed}")
        work = Work(NUMBERS)
        for i in range(PAST + WAIT):
            draws = (*(rng.random() for _ in range(5)), {c: gumbel(rng) for c in CHOICES},
                     [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
            got = work.finding(draws)
            knew = draws[0] < NUMBERS["shaky"] and draws[2] >= NUMBERS["misreads"]
            if i >= PAST and got["harm"] and knew:
                lost += 1
                source += got["crash"]
    return {"wrong_and_unwarned_though_he_knew": lost, "stopped_with_johnny": source, "share": source / lost}


def middle(share, size):
    """The smallest and largest counts inside the middle 95% for this many cases."""
    chance = [math.comb(size, k) * share**k * (1 - share) ** (size - k) for k in range(size + 1)]
    inside = [k for k in range(size + 1) if sum(chance[: k + 1]) > 0.025 and sum(chance[k:]) > 0.025]
    return inside[0], inside[-1]


def compare(model, cases):
    low, high = middle(model["share"], len(cases))
    source = sum(case["lost_at"] == "source" for case in cases)
    return {"cases": len(cases), "lost_at_source": source, "model_expects": [low, high], "passed": low <= source <= high}


if __name__ == "__main__":
    if sys.argv[1:] == ["predict"]:
        (HERE / "prediction.json").write_text(json.dumps(predict(), indent=2) + "\n")
    model = json.loads((HERE / "prediction.json").read_text())
    print(model, "expects", middle(model["share"], 8))
    if (HERE / "cases.json").exists():
        print(compare(model, json.loads((HERE / "cases.json").read_text())))
