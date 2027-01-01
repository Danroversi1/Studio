"""Johnny notices that Marie is hurt and makes amends. Does it help, and for whom?

Built on round 34 (sims/hurt.py): Marie has faith up to a limit, then goes by her record. New:
after a let-down Johnny may notice. If he does, he can make amends, which costs him something,
soothes her a little and eases the hurt she carries. Four Johnnys, on the same draws:

- "none" does nothing.
- "words" makes amends, then carries on as before.
- "change" makes amends, and for his next few accepted invitations nearly always comes.
- "quiet" changes in the same way without a word. She sees only that he comes.

Two Maries: "ready" lets amends ease her hurt at once. "proof" lets them ease it only when he
next keeps an evening, and any new let-down before then cancels them.

What her record is worth was learned in round 34 and is used unchanged. Authored: every number
in NUMBERS, her limit, and everything in sims/hurt.py.
"""

import random

from . import good_word, hurt, new_couples, round24
from .good_word import key, usual
from .kept_offers import FADE, WAITED

NUMBERS = {
    "sensitivity": 0.30,
    "limit": 0.50,
    "notices": 0.60,  # how often he notices that a let-down hurt her
    "soothes": 0.50,  # how much of the hurt she carries is left after amends
    "comfort": 0.25,  # what amends are worth to her in themselves, for each unit of hurt they ease
    "effort": 0.05,  # what making amends costs him, half of a wasted evening
    "stays_changed": 3,  # how many accepted invitations the change lasts
}
JOHNNYS = ("none", "words", "change", "quiet")


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


def play(rows, notices, own, case, n, johnny, marie, learned):
    world = {**hurt.NUMBERS, "sensitivity": n["sensitivity"]}
    record, carried, promised, changed = [0.0] * 4, 0.0, None, 0
    t = dict.fromkeys(("n", "yes", "marie", "johnny", "let_downs", "hurt", "amends", "words", "faith"), 0.0)
    for (row, gives, answer, turn_up), notice in zip(rows, notices, strict=True):
        kind = "word" if gives < world["gives_word"] else "plain"
        reliable = changed > 0 or (case == "honest" and kind == "word")
        came = turn_up < (max(own, world["honest_keeps"]) if reliable else own)
        faith = kind == "word" and carried < n["limit"]
        hope = hurt.BELIEVES if faith else hurt.counted(learned, kind, record)
        yes = answer < hurt.says_yes(row["center"], hope, world)
        pain = world["sensitivity"] * hope if yes and not came else 0.0
        value = row["good"] if yes and came else (WAITED[0], hurt.WASTED - pain) if yes else (-0.01, -0.01)
        his, hers, amends = value[0], value[1], False
        if yes:
            at = 2 if kind == "word" else 0
            record[at] = FADE * record[at] + came
            record[at + 1] = FADE * record[at + 1] + (not came)
            changed = max(0, changed - 1)
            if came:
                carried *= world["eases"]
                if promised is not None:  # the proof she was waiting for
                    hers += n["comfort"] * carried * (1 - n["soothes"])
                    carried *= n["soothes"]
            else:
                carried += pain
            promised = None
            if not came and johnny != "none" and notice < n["notices"]:
                if johnny != "words":
                    changed = n["stays_changed"]
                if johnny != "quiet":
                    amends = True
                    his -= n["effort"]
                    if marie == "ready":
                        hers += n["comfort"] * carried * (1 - n["soothes"])
                        carried *= n["soothes"]
                    else:
                        promised = True
        if row["test"]:
            for name, add in (("n", 1), ("yes", yes), ("marie", hers), ("johnny", his), ("let_downs", yes and not came),
                              ("hurt", pain), ("amends", amends), ("words", kind == "word"), ("faith", faith)):
                t[name] += add
    per = 100 / max(1, t["n"])
    return {
        "marie_value": per * t["marie"],
        "johnny_value": per * t["johnny"],
        "yes": per * t["yes"],
        "let_downs": per * t["let_downs"],
        "hurt": per * t["hurt"],
        "amends": per * t["amends"],
        "words_in_faith": 100 * t["faith"] / max(1, t["words"]),
    }


def run(params, seed):
    state = params["state"]
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    learned = state["lessons"][key(["sensitivity", n["sensitivity"]])]
    _, draw, rows = good_word.invitations(
        seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    rng = random.Random(f"amends/{seed}")
    notices, own = [rng.random() for _ in rows], usual(draw, hurt.NUMBERS)
    played = [play(rows, notices, own, case, n, params["johnny"], params["marie"], learned) for case in good_word.CASES]
    return {k: sum(p[k] for p in played) / len(played) for k in played[0]}
