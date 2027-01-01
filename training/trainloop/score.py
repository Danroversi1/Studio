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


def beyond_shuffles(rows, mean, draws=1000):
    """Is the mean above the 95th percentile of what shuffled copies give?

    Every history carries a few shuffled copies of the metric ("shuffled_0", "shuffled_1", ...), each lived with
    its exposures dealt out at random. One draw takes one copy from every history, with either sign, because which
    side of a shuffled pair is called exposed is chance too.
    """
    rng = random.Random(20261227)
    copies = [[row[name] for name in row if name.startswith("shuffled_")] for row in rows]
    means = sorted(statistics.fmean(rng.choice((-1, 1)) * rng.choice(row) for row in copies) for _ in range(draws))
    return means[int(draws * 0.95) - 1], mean > means[int(draws * 0.95) - 1]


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
    # A round may register another test: "mean" asks only the mean, "shuffles" compares it with shuffled copies.
    mean, extra = statistics.fmean(values), {}
    if gate.get("test") == "mean":
        clears = mean >= threshold if up else mean <= threshold
    elif gate.get("test") == "shuffles":
        extra["shuffled_95"], clears = beyond_shuffles([arm[seed] for seed in sorted(arm, key=int)], mean)
        extra["shuffled_95"] = round(extra["shuffled_95"], 6)
    return {
        "id": gate["id"],
        "mean": round(mean, 6),
        **extra,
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
