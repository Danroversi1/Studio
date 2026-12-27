"""The trial before registration: does Armand sometimes check and sometimes go ahead at the main setting?

    python3 rounds/r82-sense-of-control/preflight.py     (from training/)

It trains on throwaway worlds and writes only how often he does what. No return, harm, weight or comparison is
printed or kept, and the policies are thrown away.
"""

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent))

from sims.sense_of_control import counts


def main():
    spec = json.loads((HERE / "round.json").read_text())
    plan = spec["preflight"]

    def worlds(part):
        first, last = plan[f"{part}_inclusive"]
        return list(range(first, last + 1))

    rows = counts(spec["training"]["params"], worlds("practice") + worlds("selection"), worlds("count"))
    (HERE / "preflight_counts.json").write_text(json.dumps(rows, indent=1) + "\n")
    print(json.dumps(rows, indent=1))
    print("SUPPORTED" if all(row["support"] for row in rows) else "STOP")


if __name__ == "__main__":
    main()
