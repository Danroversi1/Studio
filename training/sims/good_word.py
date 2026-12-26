"""Does Marie learn, from her own evenings, whether Johnny's word is good?

Sometimes Johnny only invites her. Sometimes he gives his word that he will be there. For an
"honest" Johnny a given word is nearly always kept. For a "hollow" one it changes nothing: he
turns up as often as he would have anyway. Marie is never told which Johnny she has. She finds
out only on evenings she said yes to.

Three Maries, all trained on the first couples:
- "separate" keeps one record for his word and another for ordinary invitations.
- "lumped" keeps one record of whether he turns up, whatever he said.
- "average" keeps no record. She knows only how often such invitations are kept in general.
A fourth, "believes", takes him at his word every time.

What each record is worth is fitted, never written in. Every couple is played twice, once with
each Johnny, on the same draws. Invitations come from round 24, couples from sims/new_couples.py.

Authored: every number in NUMBERS, and the rule from round 27 that Marie weighs a good evening
against a wasted wait. "dial" changes one number, and what she learned is learned again under it.
"""

import json
import random

from . import kept_offers, new_couples, round24
from .kept_offers import FADE, logistic, logistic_inverse

NUMBERS = {
    "honest_share": 0.5,  # how many Johnnys mean it
    "gives_word": 0.25,  # how often an invitation comes with his word
    "honest_keeps": 0.95,  # how often an honest word is kept
    "usually_keeps": 0.5,  # how often he keeps an ordinary invitation, on average
    "wait_costs_marie": -0.30,
}
SPREAD = 8  # Beta total for how often he keeps ordinary invitations: real differences between couples
CASES = ("honest", "hollow")
KINDS = ("plain", "word")


def numbers(dial):
    return {**NUMBERS, **({dial[0]: dial[1]} if dial else {})}


def invitations(seed, weights, new):
    """Invitations in order, with the draws every arm shares."""
    before = round24.engine
    if new:
        round24.engine = new_couples.new_engine
    try:
        rows = kept_offers.offers(seed, weights)
    finally:
        round24.engine = before
    rng = random.Random(f"good-word/{seed}")
    return rng.random(), rng.getrandbits(64), [(row, rng.random(), rng.random(), rng.random()) for row in rows]


def usual(seed_draw, n):
    a = SPREAD * n["usually_keeps"]
    return random.Random(seed_draw).betavariate(a, SPREAD - a)


def features(style, record):
    kept, missed, word_kept, word_missed = record
    return {"separate": [1.0, kept, missed, word_kept, word_missed],
            "lumped": [1.0, kept + word_kept, missed + word_missed], "average": [1.0]}[style]


def expects(style, learned, kind, record, n):
    if style == "believes":
        if kind == "word":
            return n["honest_keeps"]
        style = "lumped"
    return logistic(sum(b * x for b, x in zip(learned[style][kind], features(style, record))))


def says_yes(center, hope, n):
    return logistic((hope * center + (1 - hope) * n["wait_costs_marie"] - 0.10) / 0.20)


def live(rows, own, case, n, hope_for):
    """Yield each invitation with her record before it. The record grows only when she says yes."""
    record = [0.0, 0.0, 0.0, 0.0]
    for row, gives, answer, turn_up in rows:
        kind = "word" if gives < n["gives_word"] else "plain"
        came = turn_up < (n["honest_keeps"] if case == "honest" and kind == "word" else own)
        hope = hope_for(kind, record)
        yes = answer < says_yes(row["center"], hope, n)
        yield row, kind, tuple(record), hope, yes, came
        if yes:
            at = 2 if kind == "word" else 0
            record[at] = FADE * record[at] + came
            record[at + 1] = FADE * record[at + 1] + (not came)


def fit(samples):
    """Logistic regression. A light penalty on what she remembers, none on the average."""
    import numpy as np

    x, y = np.array([s[0] for s in samples]), np.array([float(s[1]) for s in samples])
    penalty = np.diag([0.0] + [1.0] * (x.shape[1] - 1))
    beta = np.zeros(x.shape[1])
    beta[0] = logistic_inverse(y.mean())
    for _ in range(50):
        p = 1 / (1 + np.exp(-x @ beta))
        step = np.linalg.solve((x * (p * (1 - p))[:, None]).T @ x + penalty, x.T @ (y - p) - penalty @ beta)
        beta += step
        if abs(step).max() < 1e-10:
            break
    return beta.tolist()


def key(dial):
    return json.dumps(dial)


def train(params, seeds, state):
    """Marie's lessons, from accepted invitations in the first couples. Which Johnny each one had is drawn."""
    weights = tuple(tuple(state[mode]) for mode in round24.MODES)
    dials = [None] + [[name, value] for name, values in params["dials"].items() for value in values]
    samples = {key(d): {style: {kind: [] for kind in KINDS} for style in ("separate", "lumped", "average")} for d in dials}
    for seed in seeds:
        who, draw, rows = invitations(seed, weights, new=False)
        for dial in dials:
            n = numbers(dial)
            start = {"plain": n["usually_keeps"],
                     "word": n["honest_share"] * n["honest_keeps"] + (1 - n["honest_share"]) * n["usually_keeps"]}
            case = "honest" if who < n["honest_share"] else "hollow"
            for _, kind, record, _, yes, came in live(rows, usual(draw, n), case, n, lambda k, r: start[k]):
                if yes:
                    for style, found in samples[key(dial)].items():
                        found[kind].append((features(style, record), came))
    lessons = {d: {style: {kind: fit(rows) for kind, rows in kinds.items()} for style, kinds in found.items()}
               for d, found in samples.items()}
    return {**{mode: state[mode] for mode in round24.MODES}, "lessons": lessons}


def play(rows, own, case, n, style, learned):
    """Per 100 scored invitations, or per 100 of one kind where the name says so."""
    hope_for = lambda kind, record: expects(style, learned, kind, record, n)
    t = dict.fromkeys(("n", "words", "word_yes", "word_error", "marie_value", "johnny_value", "word_waits"), 0.0)
    trusted, tried = None, 0
    for row, kind, record, hope, yes, came in live(rows, own, case, n, hope_for):
        if kind == "word":
            if trusted is None and hope >= 0.8:
                trusted = tried
            tried += yes
        if not row["test"]:
            continue
        value = (row["good"] if came else (kept_offers.WAITED[0], n["wait_costs_marie"])) if yes else (-0.01, -0.01)
        t["n"] += 1
        t["johnny_value"] += value[0]
        t["marie_value"] += value[1]
        if kind == "word":
            t["words"] += 1
            t["word_yes"] += yes
            t["word_waits"] += yes and not came
            t["word_error"] += (hope - came) ** 2
    every, words = 100 / max(1, t["n"]), 100 / max(1, t["words"])
    out = {k: v * (every if k.endswith("value") else words) for k, v in t.items() if k not in ("n", "words")}
    out["evenings_until_trust"] = tried if trusted is None else trusted
    return out


def run(params, seed):
    state, dial = params["state"], params.get("dial")
    n, learned = numbers(dial), state["lessons"][key(dial)]
    _, draw, rows = invitations(seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    own = usual(draw, n)
    cases = (params["case"],) if "case" in params else CASES
    share = {"honest": n["honest_share"], "hollow": 1 - n["honest_share"]}
    played = {case: play(rows, own, case, n, params["marie"], learned) for case in cases}
    if len(cases) == 1:
        return played[cases[0]]
    return {k: sum(share[case] * played[case][k] for case in cases) for k in played["honest"]}
