"""Mr X solves it, and later something happens that nobody can explain. Or he doesn't solve it. The same world, both ways.

Dan, December 29, 2026: "I want to see sims of what if he solves it, but the future has another event non explicable" and "what if he
does not solve it".

Both begin with the same histories: those of round 132 in which the page has reached Mr X. In one his repair works and goes nearly
everywhere. In the other it doesn't, the thing stays as it is, and nobody is left to ask. Then four years pass, month by month. In the
same month of both something happens. It comes from the thing, or from somewhere else. Everything that anybody can see is the same in
both cases, and the program tells nobody which it was, the reader included: each is lived through as often as the other, and reported
apart. What else there might be behind "somewhere else" isn't asked.

If it came from the thing, it can come again as long as the thing is in use. If it came from somewhere else, it can come again whatever
they do about the thing. Every three months they choose: leave the thing in use, or take it out, which needs hands as in round 132.
They have learned from many earlier histories, in which they never knew the cause either, only how things went.

Every number is assumed. Outside canon except that Mr X's repair works.
"""

from types import FunctionType

import numpy as np

from . import who_is_left

OURS = {
    **who_is_left.OURS,
    "helps": 0.3,           # what good it does in a month, three times as much as in round 131: he solved it, and it is worth having
    "deep": 0.35,           # how many of the things that got this far are beyond everybody, as those know who come later
    "solves_deep": 0.4,     # how often the last one asked solves one that is
    "solves": 0.85,         # and one that isn't
    "slow_deep": 0.6,       # how often such a thing holds something that shows only after a long time
    "slow": 0.05,           # and one that isn't
    "comes": 0.02,          # how often it then shows in a month, if the thing is everywhere
    "elsewhere": 0.003,      # how often something of that size comes from somewhere else in a month
    "again": 0.1,          # how often it comes again in a month, once it has come
    "years": 4, "every": 3, "counts": 0.98,   # how long, how often they choose, and how much a month later counts
    "most": 3.0,            # how much more than at the beginning anybody can come to rely on it
    "keeps": 0.0,           # how many places are kept that can do without it
    "lives": 6000, "times": 30,
}
THING, ELSEWHERE = 0, 1


def inherited(rng, n):
    """The world as Mr X finds it: every history of round 132 in which it reached him."""
    seen = []

    def term(r, s, *rest):
        seen.append({k: v.copy() for k, v in s.items()})
        return who_is_left.term(r, s, *rest)

    worth = who_is_left.learns(rng, n)
    chain = who_is_left.chain
    FunctionType(chain.__code__, {**chain.__globals__, "term": term}, "chain", chain.__defaults__)(rng, worth, True, n)
    s = seen[3]
    here = s["broken"] > 0
    return {k: s[k][here] for k in ("wide", "broken", "lean")}


def view(t, solved, came, quiet, s):
    """What anybody can see: whether he solved it, how long it was quiet, how often something came, how much is broken, how widely it is used."""
    long = np.digitize(np.where(came > 0, quiet, t), (6, 12, 24))
    hurt = np.digitize(s["broken"] * s["lean"], (0.1, 0.5))
    return solved.astype(int), long, np.minimum(came, 3), hurt, np.minimum((4 * s["wide"]).astype(int), 3)


SHAPE = (2, 4, 4, 3, 4, 2)


def live(rng, start, solved, n, worth, explore=0.0, cause=None, when=None, act=None, keeps=None):
    """Four years, month by month. With cause and when, one thing begins in that month, and nothing else begins by itself."""
    k, months = len(solved), 12 * n["years"]
    keep = n["keeps"] if keeps is None else keeps
    wide = np.minimum(np.where(solved, start["wide"] + n["widely"] * (1 - start["wide"]), start["wide"]), 1 - keep)
    broken = np.where(solved, 0.0, np.minimum(start["broken"], wide))
    lean = np.minimum(start["lean"], n["most"])
    dice, wild, other = rng.random((3, months, k)), rng.random((months, k)), rng.integers(0, 2, (months, k))
    # which kind it is follows from whether he solved it, as in all the earlier histories
    a, b = (np.where(solved, p, 1 - p) for p in (n["solves_deep"], n["solves"]))
    deep = rng.random(k) < n["deep"] * a / (n["deep"] * a + (1 - n["deep"]) * b)
    slow = rng.random(k) < np.where(deep, n["slow_deep"], n["slow"])
    began = np.stack([~solved, np.zeros(k, bool)])       # what he didn't solve comes again
    first_cause = np.full(k, -1)
    came, quiet, due, blow, first_out = np.zeros(k, int), np.zeros(k), np.zeros(k), np.zeros(k), np.full(k, months)
    harm, good, path = np.zeros((months, k)), np.zeros((months, k)), []
    for t in range(months):
        if t % n["every"] == 0:
            at = view(t, solved, came, quiet, {"broken": broken, "lean": lean, "wide": wide})
            v = np.round(worth[at], 9)
            choice = (v[:, 1] < v[:, 0]).astype(int) if act is None else np.full(k, act)
            choice = np.where(wide > 0, np.where(wild[t] < explore, other[t], choice), 0)
            path.append((*at, choice))
            due = np.where(choice == 1, wide, 0.0)
            first_out = np.where((choice == 1) & (first_out == months), t, first_out)
        gone = np.minimum(due, np.maximum(n["hands"] - n["shared"] * broken * lean, 0) / lean)
        left = np.where(gone >= wide, 0.0, wide - gone)
        harm[t] += n["back"] * gone * lean
        broken = np.where(gone > 0, broken * left / np.maximum(wide, 1e-12), broken)
        wide, due = left, due - gone
        if cause is None:
            chance = np.where(began, n["again"], np.stack([slow * n["comes"], np.full(k, n["elsewhere"])]))
        else:
            chance = np.where(began, n["again"], 0.0)
            if cause >= 0:
                chance[cause] = np.where(t == when, 1.0, chance[cause])
        chance[THING] *= np.where(chance[THING] == 1, wide > 0, wide)
        now = dice[:2, t] < chance
        first_cause = np.where((first_cause < 0) & now.any(0), np.where(now[THING], THING, ELSEWHERE), first_cause)
        began |= now
        event = now.any(0)
        # While the thing is everywhere, it hits everybody wherever it came from, so where it strikes gives nothing away.
        broken = np.where(event, np.where(now[ELSEWHERE], 1.0, wide), broken)
        blow = np.maximum(blow, np.where(event, broken * lean, 0.0))
        quiet = np.where(event & (came == 0), t, quiet)
        came += event
        harm[t] += (broken + n["strikes"] * (1 - wide)) * lean * (1 + n["alone"] * wide)
        good[t] += n["helps"] * np.maximum(wide - broken, 0) * lean
        lean = np.where(broken == 0, lean + n["leans"] * wide * lean * np.maximum(1 - lean / n["most"], 0), lean)
        broken = np.where(broken * (1 - n["heals"]) < 0.02, 0.0, broken * (1 - n["heals"]))
    return {"harm": harm, "good": good, "blow": blow, "out": first_out, "path": path, "began": began, "came": came, "left": wide, "quiet": quiet, "first_cause": first_cause}


def learns(rng, starts, n):
    """What came of leaving it and of taking it out, for everything one could see, and how often it had been the thing."""
    k = n["lives"]
    worth, count, was = np.zeros(SHAPE), np.full(SHAPE, 1e-9), np.zeros((2, 4, 2))
    for i in range(n["times"]):
        pick = rng.integers(0, len(starts["wide"]), k)
        deep = rng.random(k) < n["deep"]
        solved = rng.random(k) < np.where(deep, n["solves_deep"], n["solves"])
        r = live(rng, {x: v[pick] for x, v in starts.items()}, solved, n, worth, explore=max(0.15, 1 - i / 12))
        cost, ahead = r["harm"] - r["good"], np.zeros(k)
        for t in range(len(cost) - 1, -1, -1):
            ahead = cost[t] + n["counts"] * ahead
            if t % n["every"] == 0:
                at, times, total = r["path"][t // n["every"]], np.zeros(SHAPE), np.zeros(SHAPE)
                np.add.at(times, at, 1)
                np.add.at(total, at, ahead)
                count += times
                worth += (total - times * worth) / count
        once = r["first_cause"] >= 0
        long = np.digitize(r["quiet"], (6, 12, 24))
        np.add.at(was, (solved[once].astype(int), long[once], (r["first_cause"][once] == THING).astype(int)), 1)
    return worth, 100 * was[..., 1] / np.maximum(was.sum(-1), 1)


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = np.random.default_rng([133, seed])
    starts = inherited(rng, n)
    worth, sure = learns(rng, starts, n)
    k = 4000
    draw = np.random.default_rng([133, seed, 1])
    pick, when = draw.integers(0, len(starts["wide"]), k), draw.integers(1, 31, k)
    start = {x: v[pick] for x, v in starts.items()}
    after = np.arange(12 * n["years"])[:, None] >= when
    out = {}
    for what, solved, cause in (("solved", True, -1), ("solved_thing", True, THING), ("solved_else", True, ELSEWHERE),
                                ("not", False, -1), ("not_else", False, ELSEWHERE)):
        for way, how in (("free", {}), ("leave", {"act": 0}), ("out", {"act": 1}), ("kept", {"keeps": 0.2})):
            r = live(np.random.default_rng([133, seed, 2]), start, np.full(k, solved), n, worth, cause=cause, when=when, **how)
            key = f"{what}_{way}"
            out[f"harm_{key}"], out[f"net_{key}"] = r["harm"].sum(0).mean(), (r["harm"] - r["good"]).sum(0).mean()
            out[f"harm_after_{key}"], out[f"blow_{key}"] = (r["harm"] * after).sum(0).mean(), r["blow"].mean()
            out[f"out_before_{key}"], out[f"out_after_{key}"] = 100 * (r["out"] < when).mean(), 100 * (r["out"] < 12 * n["years"]).mean()
            out[f"still_{key}"] = 100 * r["left"].mean()
            if way == "free":
                for name, at in (("early", when < 6), ("late", when >= 24)):
                    out[f"blow_{name}_{key}"], out[f"harm_after_{name}_{key}"] = r["blow"][at].mean(), (r["harm"] * after).sum(0)[at].mean()
    for i, name in enumerate(("early", "later", "second_year", "late")):
        out[f"suspects_{name}"] = sure[1, i]
    both = lambda x: (out[f"{x}_solved_thing_free"], out[f"{x}_solved_else_free"])
    out["solving_pays_if_quiet"] = out["net_not_free"] - out["net_solved_free"]
    out["worse_than_unsolved"] = min(both("harm")) - out["harm_not_free"]
    out["same_event_worse"] = out["harm_after_solved_else_free"] - out["harm_after_not_else_free"]
    out["quiet_makes_it_larger"] = out["blow_late_solved_thing_free"] / out["blow_early_solved_thing_free"]
    out["suspicion_fades"] = out["suspects_early"] - out["suspects_late"]
    out["looks_alike"] = abs(both("out_after")[0] - both("out_after")[1])
    out["ordered_out"], out["still_there"] = min(both("out_after")), min(both("still"))
    out["keeping_spares_thing"] = out["harm_solved_thing_free"] - out["harm_solved_thing_kept"]
    out["keeping_spares_else"] = out["harm_solved_else_free"] - out["harm_solved_else_kept"]
    out["keeping_costs_if_quiet"] = out["net_solved_kept"] - out["net_solved_free"]
    # how likely the event would have to be for solving it to be the worse of the two
    gain, loss = out["solving_pays_if_quiet"], out["net_solved_else_free"] - out["net_not_else_free"]
    out["event_must_be"] = 100 * gain / (gain + loss) if loss > 0 else 100.0
    return {x: float(v) for x, v in out.items()}
