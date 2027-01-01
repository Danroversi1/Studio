"""Some evenings matter more. If Johnny can only be there so often, which ones should he keep?

Built on round 34 (sims/hurt.py). A few invitations are big: a birthday, not a Tuesday. A big
evening is worth more to Marie if he comes, hurts more if he does not, and eases more of what she
carries. She weighs that before she says yes. All three scale with the same number, "weight".

Four Johnnys who are there equally often over all invitations, on the same draws:
- "even" is as reliable on big evenings as on others.
- "saves" keeps nearly every big evening, and fewer of the others to make up for it.
- "fails" misses most big evenings, and keeps more of the others.
- "small" is "even" in a world where nothing is big, for comparison.

A word he gives counts as in round 34: an honest one is nearly always kept. Marie does not learn
that he is better or worse on big evenings. Johnny's own enjoyment does not depend on the weight.
Authored: NUMBERS, and everything in sims/hurt.py.
"""

import random

from . import good_word, hurt, new_couples, round24
from .good_word import key, usual
from .kept_offers import FADE, WAITED, logistic

NUMBERS = {
    "sensitivity": 0.30,
    "limit": 0.50,
    "weight": 3.0,  # how many ordinary evenings a big one counts for
    "how_many": 0.10,  # how many invitations are big
    "saves_keeps": 0.95,
    "fails_keeps": 0.10,
}


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


def keeps(johnny, own, n):
    """How often he comes to a big evening and to another one. The average stays his own."""
    if johnny == "even" or johnny == "small":
        return own, own
    share, big = n["how_many"], n[f"{johnny}_keeps"]
    other = (own - share * big) / (1 - share)
    if other < 0:
        return own / share, 0.0
    if other > 1:
        return (own - (1 - share)) / share, 1.0
    return big, other


def says_yes(center, hope, weight, sensitivity):
    letdown = hurt.WASTED - sensitivity * hope * weight
    return logistic((hope * center * weight + (1 - hope) * letdown - 0.10) / 0.20)


def play(rows, bigs, own, case, n, johnny, learned):
    world = hurt.NUMBERS
    keeps_big, keeps_other = keeps(johnny, own, n)
    record, carried = [0.0] * 4, 0.0
    t = dict.fromkeys(("n", "marie", "johnny", "came", "yes", "faith", "hurt"), 0.0)
    after = {True: [0, 0], False: [0, 0]}  # misses while she had faith, and how many of them ended it
    waits = {True: [], False: []}  # invitations until her faith is back, after a miss that ended it
    lost = None
    for i, ((row, gives, answer, turn_up), draw) in enumerate(zip(rows, bigs, strict=True)):
        big = johnny != "small" and draw < n["how_many"]
        weight = n["weight"] if big else 1.0
        kind = "word" if gives < world["gives_word"] else "plain"
        chance = keeps_big if big else keeps_other
        came = turn_up < (max(chance, world["honest_keeps"]) if case == "honest" and kind == "word" else chance)
        faith = carried < n["limit"]
        if faith and lost is not None:
            waits[lost[0]].append(i - lost[1])
            lost = None
        hope = hurt.BELIEVES if faith and kind == "word" else hurt.counted(learned, kind, record)
        yes = answer < says_yes(row["center"], hope, weight, n["sensitivity"])
        pain = n["sensitivity"] * hope * weight if yes and not came else 0.0
        if yes:
            at = 2 if kind == "word" else 0
            record[at] = FADE * record[at] + came
            record[at + 1] = FADE * record[at + 1] + (not came)
            carried = carried * world["eases"] ** weight if came else carried + pain
            if faith and not came:
                after[big][0] += 1
                if carried >= n["limit"]:
                    after[big][1] += 1
                    lost = (big, i)
        if row["test"]:
            his, hers = row["good"] if yes and came else (WAITED[0], hurt.WASTED - pain) if yes else (-0.01, -0.01)
            t["n"] += 1
            t["marie"] += hers * weight if yes and came else hers
            t["johnny"] += his
            t["came"] += came
            t["yes"] += yes
            t["faith"] += faith
            t["hurt"] += pain
    per = 100 / max(1, t["n"])
    ended = {b: 100 * after[b][1] / max(1, after[b][0]) for b in after}
    out = {
        "marie_value": per * t["marie"],
        "johnny_value": per * t["johnny"],
        "would_come": per * t["came"],
        "yes": per * t["yes"],
        "hurt": per * t["hurt"],
        "has_faith": per * t["faith"],
        "big_ends_faith_more": ended[True] - ended[False] if after[True][0] and after[False][0] else 0.0,
        "slower_back_after_big": 0.0,
    }
    if waits[True] and waits[False]:
        out["slower_back_after_big"] = sum(waits[True]) / len(waits[True]) - sum(waits[False]) / len(waits[False])
    return out


def run(params, seed):
    state = params["state"]
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    learned = state["lessons"][key(["sensitivity", n["sensitivity"]])]
    _, draw, rows = good_word.invitations(
        seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    rng = random.Random(f"big-evenings/{seed}")
    bigs, own = [rng.random() for _ in rows], usual(draw, hurt.NUMBERS)
    played = [play(rows, bigs, own, case, n, params["johnny"], learned) for case in good_word.CASES]
    return {k: sum(p[k] for p in played) / len(played) for k in played[0]}
