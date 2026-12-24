"""Exploratory risk–coverage analysis. Only the three frozen public collections."""
import csv
import sys
from pathlib import Path
from fractions import Fraction
from itertools import groupby
from typing import NamedTuple

from core import ARMS, PREFIX, ROOT, parse, public, rank, report, require, sha, stats, validate_key
from models import local
from run import LOCK, PIN, manifest


class Point(NamedTuple):
    cutoff: float | None
    returned: int
    correct: int
    wrong: int
    false: int

    @property
    def risk(self):
        return Fraction(self.wrong + self.false, self.returned) if self.returned else None


def curve(ranks, key, arm):
    require(set(key) == set(ranks) and key, "Incomplete public rankings")
    # A question with no candidate remains in the coverage denominator.
    rows = [(r[arm][0][1], q, r[arm][0][0]) for q, r in ranks.items() if r[arm]]
    points = [Point(None, 0, 0, 0, 0)]
    correct = wrong = false = 0
    for cutoff, tied in groupby(sorted(rows, reverse=True), key=lambda r: r[0]):
        for _, q, choice in tied:
            if key[q] is None:
                false += 1
            elif choice != key[q]:
                wrong += 1
            else:
                correct += 1
        # Verify every threshold against the frozen evaluator independently.
        check = stats(ranks, key, arm, cutoff)
        require((correct, wrong, false) ==
                (check["acceptedHits"], check["wrongOnAnswerable"], check["falseOnEmpty"]),
                "Threshold counts disagree")
        points.append(Point(cutoff, correct + wrong + false, correct, wrong, false))
    return points


def calibration_choice(points):
    # Empirical only. Risk can fall again after an earlier miss.
    return max((p for p in points if p.returned and 10 * (p.wrong + p.false) <= p.returned),
               key=lambda p: p.returned, default=None)


def area(points, total, limit):
    require(0 <= limit <= points[-1].returned <= total and total > 0, "Unattainable range")
    # Integrate by score groups. Clipping a step never creates a selectable threshold.
    result = Fraction(0)
    for prev, p in zip(points, points[1:]):
        width = min(p.returned, limit) - min(prev.returned, limit)
        result += width * p.risk
    return result / total


def decimal(x):
    return "" if x is None else f"{float(x):.8f}"


def write_curves(collections, stream):
    out = csv.writer(stream, lineterminator="\n")
    out.writerow(["collection", "method", "cutoff", "questions", "returned", "correct", "wrong_on_answerable",
                  "false_on_empty", "coverage", "risk"])
    for split, (total, curves) in collections.items():
        for arm, points in curves.items():
            for p in points:
                out.writerow([split, arm, p.cutoff, total, *p[1:], decimal(Fraction(p.returned, total)), decimal(p.risk)])


def write_summary(collections, stream):
    out = csv.writer(stream, lineterminator="\n")
    out.writerow(["collection", "method", "questions", "max_returned", "min_positive_risk", "attained_area",
                  "full_aurc", "common_returned", "common_mean_risk", "calibration_status", "cutoff", "returned_at_cap"])
    for split, (total, curves) in collections.items():
        common = min(c[-1].returned for c in curves.values())
        for arm, points in curves.items():
            last = points[-1].returned
            reached = area(points, total, last)
            average = area(points, total, common) * total / common if common else None
            minimum = min((p.risk for p in points[1:]), default=None)
            status, threshold, count = "diagnostic", None, None
            if split == "calibration":
                chosen = calibration_choice(points)
                status = "infeasible" if chosen is None else "feasible"
                if chosen is not None:
                    threshold, count = chosen.cutoff, chosen.returned
            out.writerow([split, arm, total, last, decimal(minimum), decimal(reached),
                          decimal(reached if last == total else None), common, decimal(average), status, threshold, count])


def replay(assets):
    require(manifest() == PIN.read_bytes(), "Registration mismatch")
    lock, results = LOCK.read_bytes(), (ROOT / (PREFIX + 'results.json')).read_bytes()
    require(sha(lock) == "f9fa0a5aa24f65affa359a34bfb863c1f80e581cc54199f110577c065d6045a8" and
            sha(results) == "98d4776b58dbde5b4f84064fc4190079a0a95a63681c73d5aff95304aa0aa788", "Wrong v2 outputs")
    frozen, saved = parse(lock), parse(results)
    require(frozen["pin"] == sha(PIN.read_bytes()) and saved["lock"] == sha(lock), "Broken pin chain")
    models = local(assets)
    collections = {}
    for split in ("calibration", "regression", "challenge"):
        packets, key = public(split)
        validate_key(packets, key)
        ranks = rank(packets, *models)
        original = frozen[split] if split == "calibration" else saved[split]
        require(report(ranks, key, frozen["thresholds"]) == original, "Primary result changed")
        collections[split] = len(key), {a: curve(ranks, key, a) for a in ARMS}
    return collections


if __name__ == "__main__":
    require(len(sys.argv) == 3, "Expected local model directory and empty output directory")
    dest = Path(sys.argv[2])
    require(dest.is_dir() and not any(dest.iterdir()), "Choose an empty directory")
    data = replay(sys.argv[1])
    for suffix, writer in (("risk.csv", write_curves), ("risk-summary.csv", write_summary)):
        with (dest / ("receipt-recall-v2." + suffix)).open("x", encoding="utf-8", newline="") as out:
            writer(data, out)
