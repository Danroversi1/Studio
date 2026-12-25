"""One scorecard for the cast, carried across rounds.

scorecard/ledger.jsonl holds one line per change. The newest line for a character and
capability is the current score. Nothing is overwritten, so a score can go down and the
reason stays visible.
"""

import json

from . import spec as rounds
from .spec import RoundError

LEVELS = (0, 2, 4, 6, 8, 10)


def read(log):
    folder = rounds.ROOT / "scorecard"
    setup = json.loads((folder / "cast.json").read_text())
    passed = {row["round"] for row in log if row["passed"]}
    cast = {name for group in setup["cast"].values() for name in group}
    now = {}
    for number, line in enumerate((folder / "ledger.jsonl").read_text().splitlines(), 1):
        row = json.loads(line)
        if row["character"] not in cast or row["capability"] not in setup["capabilities"]:
            raise RoundError(f"Scorecard line {number}: unknown character or capability")
        if row["score"] not in LEVELS or not row.get("source"):
            raise RoundError(f"Scorecard line {number}: needs a level from {LEVELS} and a source")
        if row["score"] > 4 and row.get("round") not in passed:
            raise RoundError(f"Scorecard line {number}: a score above 4 needs a round that passed")
        if row["score"] == 10 and not row.get("dan_judged"):
            raise RoundError(f"Scorecard line {number}: 10 needs Dan's own judgment")
        now[row["character"], row["capability"]] = row
    return setup, now


def show(log):
    setup, now = read(log)
    for group, cast in setup["cast"].items():
        print(f"\n{group}")
        print(" " * 28 + "".join(f"{name[:11]:>12}" for name in cast))
        for capability in setup["capabilities"]:
            cells = [now.get((name, capability), {"score": 0})["score"] for name in cast]
            print(f"{capability:<28}" + "".join(f"{cell:>12}" for cell in cells))
        means = [
            sum(now.get((name, c), {"score": 0})["score"] for c in setup["capabilities"]) / len(setup["capabilities"])
            for name in cast
        ]
        print(f"{'Average out of 10':<28}" + "".join(f"{mean:>12.1f}" for mean in means))
