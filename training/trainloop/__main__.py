"""python3 -m trainloop register|smoke|run|verify ROUND, or log, or scorecard"""

import argparse
import datetime
import json
import os
import platform
import statistics
import sys
from concurrent.futures import ProcessPoolExecutor

from . import checkpoint, scorecard
from . import spec as rounds
from .score import score, sweep
from .simulate import run_one
from .spec import ROOT, PrivateFilesMissing, RoundError

LOG = ROOT / "results" / "log.jsonl"


def sweep_jobs(spec, seeds, extra):
    """One job list per assumption and value: the gate's own arms with one number changed."""
    gates = {g["id"]: g for g in spec["gates"]}
    for entry in spec.get("sensitivity", []):
        gate = gates[entry["gate"]]
        for value in entry["values"]:
            for arm in dict.fromkeys(a for a in (gate["arm"], gate.get("minus")) if a):
                # "arm" limits the change to one side of a comparison.
                change = rounds.with_value(entry["set"], value) if entry.get("arm", arm) == arm else {}
                params = {**spec["arms"][arm], **change, **extra}
                for seed in seeds:
                    yield (entry["gate"], entry["assumption"], value, arm), params, seed


# Another processor rounds the last digit of a logarithm differently. That can swap two neighbours in a ranking, or decide
# which of two equal things is called the better one. A result still counts as the same if every verdict is, at most one number
# in a thousand differs, no score by more than this, and no average over all lives by more than a tenth of its standard error.
NEARLY = 0.001


def same_but_for_rounding(saved, new):
    off, count = apart(saved, new)
    if off is None or len(off) * 1000 > count:
        return None
    rest, _ = apart(*({k: v for k, v in x.items() if k != "results"} for x in (saved, new)))
    if max(rest, default=0) > NEARLY:
        return None
    for arm, lives in saved["results"].items():
        for metric in next(iter(lives.values())):
            before, after = ([life[metric] for life in x["results"][arm].values()] for x in (saved, new))
            if before == after:
                continue
            error = statistics.stdev(before) / len(before) ** 0.5 if len(before) > 1 else 0.0
            if abs(statistics.fmean(before) - statistics.fmean(after)) > max(error / 10, NEARLY):
                return None
    return f"{len(off)} of {count} numbers differ, by at most {max(off, default=0):.6f}"


def apart(saved, new):
    """How far the numbers differ that aren't the same, and how many there are. None if anything but a number differs."""
    if isinstance(saved, (dict, list)) and type(saved) is type(new):
        keys = saved.keys() if isinstance(saved, dict) else range(len(saved))
        if len(saved) != len(new) or (isinstance(saved, dict) and keys != new.keys()):
            return None, 0
        off, count = [], 0
        for key in keys:
            more, seen = apart(saved[key], new[key])
            if more is None:
                return None, 0
            off, count = off + more, count + seen
        return off, count
    if isinstance(saved, bool) or isinstance(new, bool) or not all(isinstance(x, (int, float)) for x in (saved, new)):
        return ([], 0) if saved == new and type(saved) is type(new) else (None, 0)
    return ([abs(saved - new)] if saved != new else []), 1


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
    if spec.get("sensitivity"):
        outcome["sensitivity"] = sensitivity(spec, seeds, workers, extra)
    if trained:
        outcome["checkpoint_sha256"] = trained["sha256"]
    return outcome, rounds.sha256(rounds.canonical(outcome))


def run_apart(job):
    # An error names the first gate that asked for these settings.
    call, labels = job
    _, seed, metrics = run_one(call)
    return labels, seed, metrics


def sensitivity(spec, seeds, workers, extra):
    # Several gates often change the same number in the same arm. Each such run is done once and shared.
    # Grouped by history, so that a simulator can reuse what the changed number does not touch.
    labels, settings = {}, {}
    for label, params in ((label, params) for label, params, seed in sweep_jobs(spec, seeds[:1], {})):
        same = rounds.canonical(params)
        settings[same] = {**params, **extra}
        labels.setdefault(same, []).append(label)
    calls = [((spec["simulator"], labels[same][0], settings[same], seed), labels[same])
             for seed in seeds for same in settings]
    found = {}
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for asked, seed, metrics in pool.map(run_apart, calls, chunksize=len(settings)):
            for gate, assumption, value, arm in asked:
                found.setdefault((gate, assumption, value), {}).setdefault(arm, {})[str(seed)] = metrics
    gates = {g["id"]: g for g in spec["gates"]}
    return [
        sweep(entry, gates, [found[entry["gate"], entry["assumption"], value] for value in entry["values"]])
        for entry in spec["sensitivity"]
    ]


def show(spec, outcome):
    gates = {g["id"]: g for g in spec["gates"]}
    for g in outcome["score"]["gates"]:
        low, high = g["interval_95"]
        print(f"{'PASS' if g['passed'] else 'FAIL'}  {g['id']}: {gates[g['id']]['claim']}")
        print(f"      mean {g['mean']:+.3f}, 95% [{low:+.3f}, {high:+.3f}], "
              f"needs {gates[g['id']]['op']} {gates[g['id']]['threshold']}, "
              f"seeds {g['seeds_meeting']}/{g['seeds']}")
    for entry in outcome.get("sensitivity", []):
        print(f"\n{entry['gate']} if we change: {entry['assumption']} (authored {entry['authored']})")
        for p in entry["points"]:
            low, high = p["interval_95"]
            print(f"      {p['value']!s:<8} {p['mean']:+.3f} [{low:+.3f}, {high:+.3f}]  {p['verdict']}")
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
        if saved["results_sha256"] == digest and all(saved[k] == outcome[k] for k in outcome):
            print("REPRODUCED", digest[:16])
            return 0
        rounding = same_but_for_rounding({k: saved[k] for k in outcome}, json.loads(json.dumps(outcome)))
        if rounding:
            print(f"REPRODUCED EXCEPT FOR ROUNDING {digest[:16]}: {rounding}")
            return 0
        print("DIFFERENT RESULT", digest[:16])
        return 1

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
