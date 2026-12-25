"""python3 -m trainloop register|smoke|run|verify ROUND, or log, or scorecard"""

import argparse
import datetime
import json
import os
import platform
import sys
from concurrent.futures import ProcessPoolExecutor

from . import checkpoint, scorecard
from . import spec as rounds
from .score import score
from .simulate import run_one
from .spec import ROOT, PrivateFilesMissing, RoundError

LOG = ROOT / "results" / "log.jsonl"


def execute(spec, seeds, workers, trained=None):
    extra = {"state": trained["state"]} if trained else {}
    jobs = [
        (spec["simulator"], arm, {**params, **extra}, seed)
        for seed in seeds for arm, params in spec["arms"].items()
    ]
    results = {arm: {} for arm in spec["arms"]}
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for arm, seed, metrics in pool.map(run_one, jobs, chunksize=len(spec["arms"])):
            results[arm][str(seed)] = metrics
    outcome = {"score": score(spec, results), "results": results}
    if trained:
        outcome["checkpoint_sha256"] = trained["sha256"]
    return outcome, rounds.sha256(rounds.canonical(outcome))


def show(spec, outcome):
    gates = {g["id"]: g for g in spec["gates"]}
    for g in outcome["score"]["gates"]:
        low, high = g["interval_95"]
        print(f"{'PASS' if g['passed'] else 'FAIL'}  {g['id']}: {gates[g['id']]['claim']}")
        print(f"      mean {g['mean']:+.3f}, 95% [{low:+.3f}, {high:+.3f}], "
              f"needs {gates[g['id']]['op']} {gates[g['id']]['threshold']}, "
              f"seeds {g['seeds_meeting']}/{g['seeds']}")
    print("ROUND", "PASSED" if outcome["score"]["passed"] else "FAILED")


def log_lines():
    return [json.loads(x) for x in LOG.read_text().splitlines()] if LOG.exists() else []


def main(argv=None):
    parser = argparse.ArgumentParser(prog="trainloop", description=__doc__)
    parser.add_argument("action", choices=["register", "smoke", "run", "verify", "log", "scorecard"])
    parser.add_argument("round", nargs="?")
    parser.add_argument("--workers", type=int, default=os.cpu_count())
    args = parser.parse_args(argv)
    if args.action == "log":
        for row in log_lines():
            print(row["at"], row["round"], "PASS" if row["passed"] else "FAIL", row["results_sha256"][:16])
        return 0
    if args.action == "scorecard":
        scorecard.show(log_lines())
        return 0
    if not args.round:
        parser.error("name a round")
    name, spec = args.round, rounds.load(args.round)

    if args.action == "register":
        print(rounds.register(name)["registration_id"])
        return 0
    if args.action == "smoke":
        # Checks that the simulator runs, on seeds the round never scores. No scores are shown,
        # so a smoke run cannot be used to tune a pass mark.
        outcome, _ = execute(spec, spec["smoke_seeds"], args.workers, checkpoint.prepare(name, spec))
        sample = next(iter(outcome["results"].values()))
        print("Simulator runs. Metrics:", ", ".join(next(iter(sample.values()))))
        return 0

    registration = rounds.check_registered(name)
    path = ROOT / "results" / f"{name}.json"
    if args.action == "run" and path.exists():
        raise RoundError(f"{name} already has a result. Use verify, or register a new round.")
    if args.action == "verify" and not path.exists():
        raise RoundError(f"{name} has no saved result to verify")
    trained = checkpoint.prepare(name, spec)
    outcome, digest = execute(spec, spec["seeds"], args.workers, trained)

    if args.action == "verify":
        saved = json.loads(path.read_text())
        same = saved["results_sha256"] == digest and all(saved[k] == outcome[k] for k in outcome)
        print("REPRODUCED" if same else "DIFFERENT RESULT", digest[:16])
        return 0 if same else 1

    record = {
        "round": name,
        "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "registration_id": registration["registration_id"],
        "python": platform.python_version(),
        "results_sha256": digest,
    }
    if trained:
        checkpoint.save(name, trained)
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps({**record, **outcome}, indent=1) + "\n")
    with LOG.open("a") as log:
        log.write(json.dumps({**record, "passed": outcome["score"]["passed"]}) + "\n")
    show(spec, outcome)
    print(f"Now write rounds/{name}/developers.md, and the director brief in the project files.")
    # A failed round is a finding, not a broken program: exit 0 and let the log say FAIL.
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except PrivateFilesMissing as error:
        print(f"SKIPPED: {error}", file=sys.stderr)
        sys.exit(3)
    except RoundError as error:
        print(f"error: {error}", file=sys.stderr)
        sys.exit(2)
