"""Mr X has been badly wrong once and is mostly right. What does one sentence of Johnny's bring to his mind?

Dan's Mr X of December 29, 2026: the CEO of a competitor lab, asked last. In round 118 he counted his failures, and each weighed the
same. Here he doesn't count. He goes by the few earlier cases that come to mind, as people do who decide from experience. A case comes
to mind more easily if it meant much to him, if it resembles what he has just heard, and if somebody speaks of it.

One of his earlier repairs was a disaster. Two versions, and nobody can tell them apart from outside:

    he paid         it cost him ten times an ordinary failure
    others paid     people were hurt, he got the prize, and it cost him nothing

Everybody tells him the same facts: that the page failed and that good people had passed it. Then Johnny adds one sentence, or nothing:

    nothing
    wrong           "tell me about the one that went wrong": the disaster comes to mind
    only_you        "only you can do this": his greatest success comes to mind, just as strongly

Then he leaves the repair, uses it at once or tries it small first, while Armand is behind him or isn't. He takes what comes to mind for
what usually happens, and doesn't notice why it came to mind. Outside canon, every number is assumed.
"""

import numpy as np

from sims.it_reaches_mr_x import OURS as RACE
from sims.it_reaches_mr_x import worths

OURS = {
    "career": 200, "recalls": 8,
    "beyond": 0.1,       # how many earlier cases were beyond him: 16 in 100 of his repairs failed
    "stirs": 0.5,        # how much more easily something comes to mind the more it meant to him
    "like": 1.5,         # and if it resembles what he has heard: good people had passed those too
    "speaks": 4.0,       # and if somebody speaks of it
    "terrible": 10.0,    # what the disaster cost him if he paid, in ordinary failures
    "felt": 0.0,         # and what it cost him if others paid
    "people": 2000,
}
SAYS = ("nothing", "wrong", "only_you")
PAST = ("none", "he_paid", "others_paid")
RIVAL = {"race": (0.1, 0.2, 0.7), "alone": (1.0, 0.0, 0.0)}   # what Armand does: leaves it, uses it at once, tries it small


def train(params, seeds, state):
    return state


def careers(rng, n):
    """What came of his earlier repairs, and what each was worth to him."""
    size = (n["people"], n["career"])
    beyond = rng.random(size) < n["beyond"]
    passed = beyond | (rng.random(size) < RACE["yes_then"])
    failed = rng.random(size) < np.where(beyond, RACE["beyond_fails"], 1 - RACE["mends"])
    gain, cost = RACE["prize"] * np.exp(rng.normal(0, 0.6, size)), RACE["harm"] * np.exp(rng.normal(0, 0.4, size))
    return np.where(failed, -cost, gain), passed


def with_past(meant, passed, past, n):
    """Case 0 becomes the disaster. Its prize was as great as his greatest."""
    if past == "none":
        return meant, passed
    meant, passed = meant.copy(), passed.copy()
    passed[:, 0] = True
    most = meant[:, 1:].max(1)
    meant[:, 0] = -RACE["harm"] * n["terrible"] if past == "he_paid" else most - RACE["harm"] * n["felt"]
    return meant, passed


def comes_to_mind(meant, passed, says, past, noise, n):
    ease = n["stirs"] * np.log1p(np.abs(meant)) + n["like"] * passed
    if says == "wrong" and past != "none":
        ease[:, 0] += n["speaks"]
    if says == "only_you":
        best = np.argmax(np.where(passed, -np.inf, meant), 1)    # a success in something that nobody else could do
        ease[np.arange(len(ease)), best] += n["speaks"]
    return np.argpartition(-(ease + noise), n["recalls"], 1)[:, :n["recalls"]]


def judges(meant, idx):
    """How likely harm is and what it would cost him, by the cases that came to mind."""
    seen = np.take_along_axis(meant, idx, 1)
    bad = seen < 0
    p = (bad.sum(1) + 2 * (1 - RACE["mends"])) / (idx.shape[1] + 2)
    cost = (np.where(bad, -seen, 0).sum(1) + RACE["harm"]) / (bad.sum(1) + 1)
    return p, cost


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng, out = np.random.default_rng([129, seed]), {}
    meant, passed = careers(rng, n)
    noise = rng.gumbel(size=meant.shape)
    prize = np.exp(rng.normal(0, 0.6, 3 * n["people"]))
    prize = RACE["prize"] * rng.permutation(np.sort(prize)[-n["people"]:])     # the page climbed because it could do much
    harms = np.array([0.0, RACE["beyond_fails"], RACE["beyond_fails"] * (1 - RACE["tells"])])
    for past in PAST:
        m, was = with_past(meant, passed, past, n)
        for says in SAYS:
            idx = comes_to_mind(m, was, says, past, noise, n)
            p, cost = judges(m, idx)
            for name, rival in RIVAL.items():
                v = worths(p, prize, cost, np.tile(np.array(rival)[:, None], (1, len(p))), RACE)
                act = np.argmax(np.round(v, 9), 0)
                out[f"harm_{past}_{says}_{name}"] = 100 * harms[act].mean()
                out[f"goes_{past}_{says}_{name}"] = 100 * (act == 1).mean()
            out[f"expects_{past}_{says}"] = 100 * p.mean()
            out[f"thinks_of_it_{past}_{says}"] = 100 * (idx == 0).any(1).mean()
    out["failed"] = 100 * (meant < 0).mean()
    for name in RIVAL:
        h = {(past, says): out[f"harm_{past}_{says}_{name}"] for past in PAST for says in SAYS}
        out[f"by_itself_{name}"] = h["none", "nothing"] - h["he_paid", "nothing"]
        out[f"asking_helps_{name}"] = h["he_paid", "nothing"] - h["he_paid", "wrong"]
        out[f"asking_hurts_{name}"] = h["others_paid", "wrong"] - h["others_paid", "nothing"]
        out[f"not_knowing_{name}"] = (out[f"asking_helps_{name}"] - out[f"asking_hurts_{name}"]) / 2
        out[f"flattery_{name}"] = h["he_paid", "only_you"] - h["he_paid", "nothing"]
        out[f"who_paid_{name}"] = h["others_paid", "wrong"] - h["he_paid", "wrong"]
    return {k: float(v) for k, v in out.items()}
