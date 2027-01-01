"""Marie remembers what came after each apology. Can apologies wear out, and come back?

Built on round 35 (sims/amends.py). There, every apology comforted Marie and eased her hurt as
much as the first. Here an apology has a "force" between 0 and 1, and both effects scale with it.
The force is what his apologies tell her: how much more often he comes after one than otherwise,
in her own memory. She starts out trusting them.

    force = (comes after an apology - comes otherwise) / (1 - comes otherwise), never below 0

"forgets" is the Marie of round 35, whose force is always 1. "remembers" goes by her memory.

Johnny does nothing ("none"), apologises with "words" or with real "change", as in round 35, or
reforms halfway through the scored years: "words_then_change", or "none_then_change". For those
two, only what happens after the reform is scored.

Authored: first_trust, AFTER, OTHERWISE, and everything in sims/amends.py and sims/hurt.py.
"""

import random
from statistics import fmean

from . import good_word, hurt, new_couples, round24
from .amends import NUMBERS as AMENDS
from .good_word import key, usual
from .kept_offers import FADE, WAITED

NUMBERS = {
    **AMENDS,
    "first_trust": 2.0,  # how many evenings her starting trust in apologies is worth
}
AFTER, OTHERWISE = 0.95, 0.5  # what she assumes before she has seen anything
STRONG = 0.7


def train(params, seeds, state):
    """Marie's lessons come from round 34. Her memory of apologies grows inside each history."""
    return state


class Apologies:
    """How often he came on evenings after an apology, and on all the others."""

    def __init__(self, mass):
        self.mass, self.seen = mass, {True: [0.0, 0.0], False: [0.0, 0.0]}

    def add(self, after_apology, came):
        kept, times = self.seen[after_apology]
        self.seen[after_apology] = [FADE * kept + came, FADE * times + 1]

    def rate(self, after_apology):
        kept, times = self.seen[after_apology]
        start = AFTER if after_apology else OTHERWISE
        return (kept + self.mass * start) / (times + self.mass)

    def force(self):
        otherwise = self.rate(False)
        return max(0.0, (self.rate(True) - otherwise) / (1 - otherwise)) / ((AFTER - OTHERWISE) / (1 - OTHERWISE))


def play(rows, notices, own, case, n, johnny, remembers, learned):
    world = {**hurt.NUMBERS, "sensitivity": n["sensitivity"]}
    tested = [i for i, row in enumerate(rows) if row[0]["test"]]
    before, _, reform = johnny.partition("_then_")
    turn = tested[len(tested) // 2] if tested and reform else len(rows)
    record, carried, changed, apologised, memory = [0.0] * 4, 0.0, 0, False, Apologies(n["first_trust"])
    t = dict.fromkeys(("n", "evenings", "comfort", "johnny", "let_downs", "words", "faith"), 0.0)
    forces, until_strong = [], None
    for i, ((row, gives, answer, turn_up), notice) in enumerate(zip(rows, notices, strict=True)):
        now = reform if i >= turn else before
        kind = "word" if gives < world["gives_word"] else "plain"
        reliable = changed > 0 or (case == "honest" and kind == "word")
        came = turn_up < (max(own, world["honest_keeps"]) if reliable else own)
        faith = kind == "word" and carried < n["limit"]
        hope = hurt.BELIEVES if faith else hurt.counted(learned, kind, record)
        yes = answer < hurt.says_yes(row["center"], hope, world)
        pain = world["sensitivity"] * hope if yes and not came else 0.0
        value = row["good"] if yes and came else (WAITED[0], hurt.WASTED - pain) if yes else (-0.01, -0.01)
        his, comfort, scored = value[0], 0.0, row["test"] and (not reform or i >= turn)
        if yes:
            at = 2 if kind == "word" else 0
            record[at] = FADE * record[at] + came
            record[at + 1] = FADE * record[at + 1] + (not came)
            memory.add(apologised, came)
            changed, apologised = max(0, changed - 1), False
            if came:
                carried *= world["eases"]
            else:
                carried += pain
                if now != "none" and notice < n["notices"]:
                    force = min(1.0, memory.force()) if remembers else 1.0
                    if scored:
                        forces.append(force)
                    if i >= turn and until_strong is None and force >= STRONG:
                        until_strong = len(forces) - 1
                    eased = carried * (1 - n["soothes"]) * force
                    comfort = n["comfort"] * eased
                    carried -= eased
                    his -= n["effort"]
                    apologised = True
                    if now == "change":
                        changed = n["stays_changed"]
        if scored:
            for name, add in (("n", 1), ("evenings", value[1]), ("comfort", comfort), ("johnny", his),
                              ("let_downs", yes and not came), ("words", kind == "word"), ("faith", faith)):
                t[name] += add
    per = 100 / max(1, t["n"])
    return {
        "marie_value": per * (t["evenings"] + t["comfort"]),
        "marie_evenings": per * t["evenings"],
        "johnny_value": per * t["johnny"],
        "let_downs": per * t["let_downs"],
        "words_in_faith": 100 * t["faith"] / max(1, t["words"]),
        "force": 100 * (fmean(forces) if forces else 1.0),
        "first_force": 100 * (forces[0] if forces else 1.0),
        "apologies_until_strong": float(len(forces) if until_strong is None else until_strong),
    }


def run(params, seed):
    state = params["state"]
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    learned = state["lessons"][key(["sensitivity", n["sensitivity"]])]
    _, draw, rows = good_word.invitations(
        seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    rng = random.Random(f"worn-out/{seed}")
    notices, own = [rng.random() for _ in rows], usual(draw, hurt.NUMBERS)
    played = [play(rows, notices, own, case, n, params["johnny"], params["remembers"], learned) for case in good_word.CASES]
    return {k: sum(p[k] for p in played) / len(played) for k in played[0]}
