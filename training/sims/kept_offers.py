"""Does an offer Johnny kept, or missed, change what Marie expects of the next one?

Built on the round 24 engine (see sims/round24.py for how to run it). Johnny makes the
offers his round 24 policy chooses. New here: after she says yes, he may not turn up.
Marie remembers which accepted offers he kept, and learns from other histories what that
memory is worth. The sign and size of the effect are fitted, never written in.

Two worlds:
- "steady": each Johnny has his own lasting reliability, so the past is informative.
- "chance": every Johnny keeps an offer three times in four, whatever came before. Here
  the past means nothing, and a sound learner should find that out.

Authored assumptions: RELIABLE, FADE, WAITED and the rule that Marie weighs a good evening
against a wasted wait. Results describe this model, not real couples.
"""

import random
from functools import lru_cache

from . import round24

RELIABLE = (6, 2)  # Beta parameters: mean 0.75, with real differences between histories
FADE = 0.8  # weight an older offer keeps each time a newer one is resolved
WAITED = (-0.10, -0.30)  # what a missed evening costs Johnny and Marie
WORLDS = ("steady", "chance")


@lru_cache(maxsize=8)
def offers(seed, weights):
    """Every offer in one history, in order, with the draws all arms share."""
    import numpy as np

    policy, rows, prior = round24.engine()
    pool = {mode: np.array(w) for mode, w in zip(round24.MODES, weights)}
    world = policy.build(rows[seed], prior)
    action = policy.decide(world, pool)[0]["full"]
    rng = random.Random(f"kept-offers/{seed}")
    own = rng.betavariate(*RELIABLE)
    average = RELIABLE[0] / sum(RELIABLE)
    out = []
    for i, choice in enumerate(action):
        yes, turn_up = rng.random(), rng.random()
        if choice == 2:
            continue
        arm = world["arms"][choice]
        out.append({
            "test": bool(world["actor"]["day"][i] >= policy.TEST),
            "center": float(arm["center"][i]),
            "good": [float(x) - 0.10 for x in arm["expected"][i]],
            "yes": yes,
            "keeps": {"steady": turn_up < own, "chance": turn_up < average},
        })
    return out


def logistic(x):
    from math import exp

    return 1 / (1 + exp(-max(-30.0, min(30.0, x))))


def says_yes(center, hope):
    """Round 24's acceptance curve, with the evening weighed by the chance that it happens."""
    return logistic((hope * center + (1 - hope) * WAITED[1] - 0.10) / 0.20)


def hope_of(beta, kept, missed):
    return logistic(beta[0] + beta[1] * kept + beta[2] * missed)


def walk(rows, world, beta):
    """Yield each offer with Marie's memory before it, updating on what she lived through."""
    kept = missed = 0.0
    for row in rows:
        hope = hope_of(beta, kept, missed)
        accepted = row["yes"] < says_yes(row["center"], hope)
        yield row, kept, missed, hope, accepted
        if accepted:
            came = row["keeps"][world]
            kept, missed = FADE * kept + came, FADE * missed + (not came)


def fit(samples):
    """Logistic regression with a light penalty on the two memory weights, none on the mean."""
    import numpy as np

    x = np.array([[1.0, k, m] for k, m, _ in samples])
    y = np.array([float(came) for _, _, came in samples])
    penalty = np.diag([0.0, 1.0, 1.0])
    beta = np.zeros(3)
    for _ in range(50):
        p = 1 / (1 + np.exp(-x @ beta))
        step = np.linalg.solve((x * (p * (1 - p))[:, None]).T @ x + penalty, x.T @ (y - p) - penalty @ beta)
        beta += step
        if abs(step).max() < 1e-10:
            break
    return beta.tolist()


def train(params, seeds, state):
    """Start from the round 24 policy. Learn only from accepted offers in training histories."""
    weights = tuple(tuple(state[mode]) for mode in round24.MODES)
    memory, plain = {}, {}
    for world in WORLDS:
        start = [logistic_inverse(RELIABLE[0] / sum(RELIABLE)), 0.0, 0.0]
        samples = [
            (kept, missed, row["keeps"][world])
            for seed in seeds
            for row, kept, missed, _, accepted in walk(offers(seed, weights), world, start)
            if accepted
        ]
        memory[world] = fit(samples)
        rate = sum(came for _, _, came in samples) / len(samples)
        plain[world] = [logistic_inverse(rate), 0.0, 0.0]
    return {**state, "memory": memory, "plain": plain}


def logistic_inverse(p):
    from math import log

    return log(p / (1 - p))


def run(params, seed):
    state, world = params["state"], params["world"]
    beta = state["memory" if params["remembers"] else "plain"][world]
    weights = tuple(tuple(state[mode]) for mode in round24.MODES)
    total = dict.fromkeys(
        ("offers", "accepted", "waited", "johnny_value", "marie_value", "squared_error",
         "yes_after_kept", "yes_after_missed", "yes_before"), 0.0)
    for row, kept, missed, hope, accepted in walk(offers(seed, weights), world, beta):
        if not row["test"]:
            continue
        came = row["keeps"][world]
        value = (row["good"] if came else WAITED) if accepted else (-0.01, -0.01)
        total["offers"] += 1
        total["accepted"] += accepted
        total["waited"] += accepted and not came
        total["johnny_value"] += value[0]
        total["marie_value"] += value[1]
        # Scored on every offer, including those she declined, so both arms face the same cases.
        total["squared_error"] += (hope - came) ** 2
        # The same invitation on the same day, after one more kept or one more missed offer.
        total["yes_before"] += says_yes(row["center"], hope)
        total["yes_after_kept"] += says_yes(row["center"], hope_of(beta, FADE * kept + 1, FADE * missed))
        total["yes_after_missed"] += says_yes(row["center"], hope_of(beta, FADE * kept, FADE * missed + 1))
    n = max(1.0, total["offers"])
    out = {k: 100 * v / n for k, v in total.items() if k != "offers"}
    out["offers"] = total["offers"]
    out["both_value"] = out["johnny_value"] + out["marie_value"]
    out["yes_gap"] = out["yes_after_kept"] - out["yes_after_missed"]
    out["miss_minus_keep"] = (out["yes_before"] - out["yes_after_missed"]) - (out["yes_after_kept"] - out["yes_before"])
    return out
