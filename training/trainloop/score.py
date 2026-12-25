"""Score the registered gates. A gate passes on all of its conditions or fails."""

import random
import statistics

BOOTSTRAP = 4000


def interval(values):
    """95% percentile bootstrap interval of the mean, with a fixed seed."""
    rng = random.Random(20261225)
    n = len(values)
    means = sorted(sum(rng.choices(values, k=n)) / n for _ in range(BOOTSTRAP))
    return means[int(BOOTSTRAP * 0.025)], means[int(BOOTSTRAP * 0.975) - 1]


def score_gate(gate, results):
    """Compare one metric with a threshold, or with another arm on the same seeds."""
    arm = results[gate["arm"]]
    other = results[gate["minus"]] if gate.get("minus") else None
    values = [
        arm[seed][gate["metric"]] - (other[seed][gate["metric"]] if other else 0.0)
        for seed in sorted(arm, key=int)
    ]
    low, high = interval(values)
    threshold, up = gate["threshold"], gate["op"] == ">="
    met = [v >= threshold if up else v <= threshold for v in values]
    share = sum(met) / len(met)
    # The whole interval must clear the threshold, not only the mean.
    clears = low >= threshold if up else high <= threshold
    return {
        "id": gate["id"],
        "mean": round(statistics.fmean(values), 6),
        "interval_95": [round(low, 6), round(high, 6)],
        "seeds_meeting": sum(met),
        "seeds": len(met),
        "passed": clears and share >= gate["min_seed_share"],
    }


def sweep(entry, gates, results):
    """Score one gate at each value of one assumption, and say where its verdict changes.

    "holds": the whole interval is on the claimed side. "reversed": the whole interval is on
    the other side. "unclear": the interval includes the threshold.
    """
    gate = gates[entry["gate"]]
    points = []
    for value, arms in zip(entry["values"], results, strict=True):
        found = score_gate({**gate, "min_seed_share": 0.0}, arms)
        low, high = found["interval_95"]
        against = high < gate["threshold"] if gate["op"] == ">=" else low > gate["threshold"]
        verdict = "holds" if found["passed"] else "reversed" if against else "unclear"
        points.append({"value": value, "mean": found["mean"], "interval_95": found["interval_95"], "verdict": verdict})
    changes = [
        [a["value"], b["value"]] for a, b in zip(points, points[1:]) if a["verdict"] != b["verdict"]
    ]
    return {"assumption": entry["assumption"], "gate": entry["gate"], "authored": entry["authored"],
            "points": points, "verdict_changes_between": changes}


def score(spec, results):
    gates = [score_gate(gate, results) for gate in spec["gates"]]
    means = {
        arm: {
            metric: round(statistics.fmean(row[metric] for row in rows.values()), 6)
            for metric in sorted(next(iter(rows.values())))
        }
        for arm, rows in results.items()
    }
    return {"passed": all(g["passed"] for g in gates), "gates": gates, "arm_means": means}
