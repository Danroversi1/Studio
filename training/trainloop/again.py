"""Rerun a saved round like `verify`, but tell a difference in rounding from a different result.

    python3 -m trainloop.again r123-still-tell-us

Another processor rounds the last digit of a logarithm differently. That can swap two neighbours in a ranking, or decide which of
two equal things is called the better one. A result still counts as the same if every verdict is, at most one number in a thousand
differs, no score by more than NEARLY, and no average over all lives by more than a tenth of its standard error.

This is a file of its own because some rounds were registered together with `__main__.py`.
"""

import json
import os
import statistics
import sys

from . import checkpoint, spec
from .__main__ import execute
from .spec import ROOT, PrivateFilesMissing, RoundError

NEARLY = 0.001
SELDOM = 0.03         # of the histories may take another course, see `another_course`
# Numbers that count which of two equal things comes out on top, so that rounding alone decides many of them. No mark uses them.
TIES = {name: ("twins_one",) for name in ("r137-kept-lives", "r138-partly-the-same")}    # two people about whom this way of knowing says the same


def without_ties(name, x):
    """The same numbers without those of TIES. Everything else is compared as strictly as in any round."""
    if isinstance(x, dict):
        return {k: without_ties(name, v) for k, v in x.items() if not str(k).endswith(TIES.get(name, ()))}
    return [without_ties(name, v) for v in x] if isinstance(x, list) else x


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


def another_course(saved, new):
    """In a world where people choose between nearly equal things, one last digit can send a whole history another way.

    Still the same result if that happened to at most SELDOM of the histories, every other history is the same but for rounding, every
    verdict is the same, and no average moved by more than half its standard error. Asked only after `same_but_for_rounding` said no."""
    def verdicts(x):
        return ([(g["id"], g["passed"]) for g in x["score"]["gates"]], [[p["verdict"] for p in s["points"]] for s in x.get("sensitivity", [])])

    if verdicts(saved) != verdicts(new) or saved.get("checkpoint_sha256") != new.get("checkpoint_sha256"):
        return None
    strayed, count, most = 0, 0, 0.0
    for arm, lives in saved["results"].items():
        if lives.keys() != new["results"][arm].keys():
            return None
        for seed, before in lives.items():
            off, _ = apart(before, new["results"][arm][seed])
            if off is None:
                return None
            strayed, count = strayed + (max(off, default=0) > NEARLY), count + 1
        for metric in next(iter(lives.values())):
            before, after = ([life[metric] for life in x["results"][arm].values()] for x in (saved, new))
            if before != after:
                error = statistics.stdev(before) / len(before) ** 0.5 if len(before) > 1 else 0.0
                moved = abs(statistics.fmean(before) - statistics.fmean(after))
                if moved > max(error / 2, NEARLY):
                    return None
                most = max(most, moved / error if error else 0.0)
    if strayed > SELDOM * count:
        return None
    return f"{strayed} of {count} histories took another course, no average moved by more than {most:.2f} of its standard error"


def main(name):
    design = spec.load(name)
    spec.check_registered(name)
    path = ROOT / "results" / f"{name}.json"
    if not path.exists():
        raise RoundError(f"{name} has no saved result to verify")
    outcome, digest = execute(design, design["seeds"], os.cpu_count(), checkpoint.prepare(name, design))
    saved = json.loads(path.read_text())
    if saved["results_sha256"] == digest and all(saved[k] == outcome[k] for k in outcome):
        print("REPRODUCED", digest[:16])
        return 0
    old, new = without_ties(name, {k: saved[k] for k in outcome}), without_ties(name, json.loads(json.dumps(outcome)))
    rounding = same_but_for_rounding(old, new)
    if rounding:
        if name in TIES:
            print("left out, because ties decide them:", *TIES[name])
        print(f"REPRODUCED EXCEPT FOR ROUNDING {digest[:16]}: {rounding}")
        return 0
    course = another_course(old, new)
    if course:
        print(f"REPRODUCED, THOUGH NOT EVERY HISTORY {digest[:16]}: {course}; every verdict is the same")
        return 0
    print("DIFFERENT RESULT", digest[:16])
    return 1


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1]))
    except PrivateFilesMissing as problem:
        print(problem, file=sys.stderr)
        sys.exit(3)
    except RoundError as problem:
        print(f"error: {problem}", file=sys.stderr)
        sys.exit(2)
