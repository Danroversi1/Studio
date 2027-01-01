"""When it fails everywhere at once, who is left to take it out?

GPT's idea after round 131: whoever holds up the people who are hit is not free to take the thing out. This is round 131 (each_fix) with one
change. Taking it out needs hands, month by month. There are only so many, and those who are hit need them first. An order to take it
out stays in force until somebody orders a repair. With hands without end, everything comes out as in round 131, to the last digit.

The fair rival has as many hands, but a separate crew, which nobody can call to the people who are hit. The difference between the two
is what it does that the same people are needed twice.

Before this one we tried GPT's other idea on practice lives: that each controls only a part, and has to agree. It changed little that
mattered, since whenever one of them wanted it all out, the others agreed. So it wasn't built.

Every number is assumed, and nothing here is canon except Dan's sentence and the order in which they are asked.
"""

from types import FunctionType

import numpy as np

from . import each_fix

OURS = {
    **each_fix.OURS,
    "hands": 0.5,    # how much can be taken out in a month, or held up, in shares of everybody as reliant as at the beginning
    "shared": 1.0,   # how far those who are hit need the same hands (0: a crew of its own)
}


def begin(k, n):
    return {**each_fix.begin(k, n), "due": np.zeros(k)}


def term(rng, s, act, beyond, n, months):
    """One holder's months, as in each_fix, but taking it out needs hands."""
    k = len(act)
    wide, broken, lean, hidden, due = (s[x].copy() for x in ("wide", "broken", "lean", "hidden", "due"))
    draw = rng.random((3, k))
    month = rng.random((months, k))
    tried, fixes = (act == 1) | (act == 2), (act >= 1) & (act <= 3)
    fault = draw[0] < n["fault"]
    used = fixes & ~(tried & fault & (draw[1] < n["tells"]))
    works = used & ~fault
    reaches = np.where(act == 1, np.maximum(wide, broken), wide + n["widely"] * (1 - wide))
    hurts = lambda b, w, e: b * e * (1 + n["alone"] * w)
    # due: how much is still to be taken out. A repair ends the order, and leaving things as they are doesn't.
    due = np.where(act == 4, wide, np.where(act == 5, wide / 2, np.where(fixes, 0.0, np.minimum(due, wide))))
    harm, good = np.zeros(k), np.zeros(k)
    harm += np.where(tried, hurts(broken, wide, lean), 0.0)
    now_hidden = draw[2] < np.where(beyond, n["hidden_beyond"], n["hidden"])
    hidden = np.where(used, now_hidden, hidden)
    wide = np.where(used, reaches, wide)
    broken = np.where(works, 0.0, np.where(used, wide, broken))
    new, peak = np.zeros(k), np.where(due > 0, 0.0, broken * lean)
    for i in range(months):
        free = np.maximum(n["hands"] - n["shared"] * broken * lean, 0)
        gone = np.minimum(due, free / lean)
        left = np.where(gone >= wide, 0.0, wide - gone)
        harm += n["back"] * gone * lean
        broken = np.where(gone > 0, broken * left / np.maximum(wide, 1e-12), broken)
        wide, due, hidden = left, due - gone, hidden & (left > 0)
        peak = np.maximum(peak, broken * lean)
        appears = hidden & (month[i] < n["appears"] * wide) & (broken < wide)
        new = np.maximum(new, np.where(appears, wide * lean, 0.0))
        broken = np.where(appears, wide, broken)
        peak = np.maximum(peak, broken * lean)
        harm += hurts(broken + n["strikes"] * (1 - wide), wide, lean)
        good += n["helps"] * np.maximum(wide - broken, 0) * lean
        lean = np.where(broken == 0, lean * (1 + n["leans"] * wide), lean)
        broken = broken * (1 - n["heals"])
        broken = np.where(broken < 0.02, 0.0, broken)
    solved = works | ((act == 4) & (wide == 0))
    return {"wide": wide, "broken": broken, "lean": lean, "hidden": hidden, "due": due}, harm, good, solved, new, peak


def with_hands(f):
    """The same function of round 131, which must stay as it was scored, but with the months above."""
    return FunctionType(f.__code__, {**vars(each_fix), "term": term, "begin": begin}, f.__name__, f.__defaults__)


learns, chain = with_hands(each_fix.learns), with_hands(each_fix.chain)


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    kinds = {"same": {}, "crew": {"shared": 0.0}, "same_wise": {"others": 1.0},
             "crew_wise": {"others": 1.0, "shared": 0.0}}
    out = {}
    for kind, change in kinds.items():
        m = {**n, **change}
        worth = learns(np.random.default_rng([132, seed]), m)
        ways = {"free": {}, "leave": {"always": 0}, "out": {"always": 4}, "one": {"most": 1}, "two": {"most": 2}}
        for sort, beyond in (("beyond", True), ("ordinary", False)):
            for way, how in ways.items():
                harm, good, peak, rows = chain(np.random.default_rng([132, seed, 1]), worth, beyond, m, **how)
                key = f"{kind}_{way}_{sort}"
                out[f"harm_{key}"], out[f"net_{key}"] = harm.mean(), (harm - good).mean()
                out[f"catastrophe_{key}"] = 100 * (peak > m["too_much"]).mean()
                if way == "free":
                    for who, r in zip(each_fix.HOLDERS, rows, strict=True):
                        asked, wants = r["asked"], r["asked"] & (r["act"] >= 4)
                        out[f"asked_{who}_{kind}_{sort}"] = 100 * asked.mean()
                        out[f"out_{who}_{kind}_{sort}"] = 100 * wants.sum() / max(asked.sum(), 1)
    h = lambda key: out[f"harm_{key}_beyond"]
    out["twice_needed_costs"] = h("same_free") - h("crew_free")
    out["twice_needed_catastrophes"] = out["catastrophe_same_free_beyond"] - out["catastrophe_crew_free_beyond"]
    out["repairing_loses"] = out["net_same_free_beyond"] - out["net_same_leave_beyond"]
    out["repairing_loses_with_crew"] = out["net_crew_free_beyond"] - out["net_crew_leave_beyond"]
    out["repairing_pays_ordinary"] = out["net_same_leave_ordinary"] - out["net_same_free_ordinary"]
    out["stopping_after_one_costs"] = h("same_one") - h("same_free")
    out["wisdom_spares_same"], out["wisdom_spares_crew"] = h("same_free") - h("same_wise_free"), h("crew_free") - h("crew_wise_free")
    return {k: float(v) for k, v in out.items()}
