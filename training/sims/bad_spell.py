"""A good Johnny has a bad spell. What does it do to Marie, and how do they come back?

Built on round 34 (sims/hurt.py). Johnny keeps 85% of evenings and nearly all of those he gave his
word on. Then, for "spell" invitations, he keeps only 15% of any kind. Then he is himself again.
Marie is told nothing. Three things vary:

- "none", "pretends" or "tells". One who pretends goes on giving his word as usual. One who tells
  stops giving it while he knows he cannot keep it, so those invitations are ordinary ones.
- Marie's limit is fixed, or grows with the evenings he has kept (round 41).

Scored from the start of the spell until "after" invitations past its end, on the same draws.
Authored: NUMBERS, and everything in sims/hurt.py.
"""

from . import good_word, hurt, new_couples, round24
from .good_word import key
from .kept_offers import FADE

NUMBERS = {"sensitivity": 0.30, "limit": 0.50, "grows": 0.05, "spell": 10, "badly": 0.15}
WELL, AFTER = 0.85, 15


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


def play(rows, n, johnny, history, learned):
    world = {**hurt.NUMBERS, "sensitivity": n["sensitivity"]}
    grows = n["grows"] if history else 0.0
    end = max(len(rows) - AFTER, n["spell"])  # a couple with no invitations at all scores zero
    start = end - n["spell"]
    record, carried = [0.0] * 4, 0.0
    t = dict.fromkeys(("value", "hurt", "during", "after", "yes_during", "yes_after"), 0.0)
    back = None
    for i, (row, gives, answer, turn_up) in enumerate(rows):
        bad = johnny != "none" and start <= i < end
        kind = "word" if gives < world["gives_word"] and not (bad and johnny == "tells") else "plain"
        came = turn_up < (n["badly"] if bad else world["honest_keeps"] if kind == "word" else WELL)
        faith = carried < n["limit"] + grows * (record[0] + record[2])
        hope = hurt.BELIEVES if faith and kind == "word" else hurt.counted(learned, kind, record)
        yes = answer < hurt.says_yes(row["center"], hope, world)
        pain = world["sensitivity"] * hope if yes and not came else 0.0
        if yes:
            at = 2 if kind == "word" else 0
            record[at] = FADE * record[at] + came
            record[at + 1] = FADE * record[at + 1] + (not came)
            carried = carried * world["eases"] if came else carried + pain
        if i >= start:
            t["value"] += (row["good"][1] if came else hurt.WASTED - pain) if yes else -0.01
            t["hurt"] += pain
            t["during" if i < end else "after"] += faith
            t["yes_during" if i < end else "yes_after"] += yes
        if i >= end and faith and back is None:
            back = i - end
    scored = n["spell"] + AFTER
    return {
        "marie_value": 100 * t["value"] / scored,
        "hurt": 100 * t["hurt"] / scored,
        "faith_during": 100 * t["during"] / n["spell"],
        "faith_after": 100 * t["after"] / AFTER,
        "yes_during": 100 * t["yes_during"] / n["spell"],
        "yes_after": 100 * t["yes_after"] / AFTER,
        "faith_back_after": float(AFTER if back is None else back),
    }


def run(params, seed):
    state = params["state"]
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    learned = state["lessons"][key(["sensitivity", n["sensitivity"]])]
    _, _, rows = good_word.invitations(
        seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    # A couple can have too few invitations for a history, a spell and a return: go round again.
    rows = list(rows)
    while rows and len(rows) < 2 * (n["spell"] + AFTER):
        rows += rows
    return play(rows, n, params["johnny"], params["history"], learned)
