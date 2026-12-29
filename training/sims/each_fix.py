"""They fix it, and it works. Then something larger fails. Does each attempt make the next disaster worse, and who would have stopped?

Dan, December 29, 2026: "as they try to fix the problem, the consequences are more catastrophic." GPT's rule for it: each repair
truly solves the problem in front of the one who makes it, and its success prepares the next, larger failure. Nothing in this program
says that a later failure is larger. A first page has failed where Johnny's lab had used it. Whenever something is broken, the next one
is asked: Johnny's lab, Armand, the government, and Mr X last. Each may

    leave      do nothing
    narrow     try a repair small, then use it only where the thing already is
    wide       try it small, then use it nearly everywhere, so that the known problem can't come back elsewhere
    fast       use it nearly everywhere at once
    back       take it out everywhere, and pay for what people had come to rely on
    half       take it out of half of the places, and leave the rest as it is

A small trial shows a fault of the repair itself. It can't show a fault that only appears once the repair is in many places. In
ordinary kinds of thing that is rare, in kinds that are beyond everybody it is common. When it appears, everything that has the
repair fails together. While all is well, people come to rely on it more. Whoever is hit gets by better the more places do without it.

Everybody has learned from many earlier histories what came of each choice, for both kinds, which one knows afterwards. Nobody knows which kind this is.
A failure makes each of them surer that it is beyond everybody, but he doubts that somebody else's failure says much about his own
repair. Outside canon except for Dan's sentence and the order in which they are asked. Every number is assumed.
"""

import numpy as np

HOLDERS = ("lab", "armand", "government", "mr_x")
ACTS = ("leave", "narrow", "wide", "fast", "back", "half")
OURS = {
    "beyond": 0.15,       # how many earlier problems were beyond everybody
    "fault": 0.25,        # how often a repair has a fault of its own
    "tells": 0.9,         # how often a small trial shows it
    "hidden": 0.05,       # how often an ordinary repair has a fault that appears only in many places
    "hidden_beyond": 0.6,   # and one for something that is beyond everybody
    "appears": 0.6,       # how often such a fault appears in a month, if the repair is everywhere
    "helps": 0.1,         # what good it does in a month where it works, in months of harm
    "strikes": 0.05,      # how often the known problem strikes in a month where there is no repair
    "leans": 0.15,        # how much more people rely on it after a good month
    "alone": 1.0,         # how much worse it is to be hit when nobody does without it
    "widely": 0.8,        # how much of what is left a wide repair reaches
    "heals": 0.1,         # how much of the harm goes away by itself in a month
    "back": 1.0,          # what it costs to take it out, in months of harm
    "later": 0.7,         # how much what comes after his own months counts for the one who decides
    "others": 0.3,        # how much somebody else's failure tells him about his own repair
    "warned": 2.29,       # how much Ilya's warning raises the odds that it is beyond everybody (round 125), from Armand on
    "reminded": 1.5, "costs": 2.0,   # what Johnny's question does to Mr X if he paid for his own disaster (reckoned on round 130)
    "too_much": 1.0,      # a catastrophe: as many hit at one time as if everybody had been when it all began
    "months": 4, "after": 8, "first": 0.2, "people": 4000, "rounds": 60,
}


def begin(k, n):
    return {"wide": np.full(k, n["first"]), "broken": np.full(k, n["first"]), "lean": np.ones(k), "hidden": np.zeros(k, bool)}


def term(rng, s, act, beyond, n, months):
    """One holder's months: the new state, harm, good, whether his problem was gone, how large a new failure was, and the worst moment."""
    k = len(act)
    wide, broken, lean, hidden = (s[x].copy() for x in ("wide", "broken", "lean", "hidden"))
    draw = rng.random((3, k))
    month = rng.random((months, k))
    tried, fixes = (act == 1) | (act == 2), (act >= 1) & (act <= 3)
    fault = draw[0] < n["fault"]
    used = fixes & ~(tried & fault & (draw[1] < n["tells"]))
    works = used & ~fault
    reaches = np.where(act == 1, np.maximum(wide, broken), wide + n["widely"] * (1 - wide))
    hurts = lambda b, w, e: b * e * (1 + n["alone"] * w)
    harm, good = np.where(act >= 4, n["back"] * wide * lean / (1 + (act == 5)), 0.0), np.zeros(k)
    harm += np.where(tried, hurts(broken, wide, lean), 0.0)                # the month that a trial takes
    now_hidden = draw[2] < np.where(beyond, n["hidden_beyond"], n["hidden"])
    hidden = np.where(used, now_hidden, hidden & (act != 4))
    wide = np.where(used, reaches, np.where(act == 4, 0.0, np.where(act == 5, wide / 2, wide)))
    broken = np.where(works | (act == 4), 0.0, np.where(used, wide, np.where(act == 5, broken / 2, broken)))
    solved, new, peak = works | (act == 4), np.zeros(k), broken * lean
    for i in range(months):
        appears = hidden & (month[i] < n["appears"] * wide) & (broken < wide)
        new = np.maximum(new, np.where(appears, wide * lean, 0.0))
        broken = np.where(appears, wide, broken)
        peak = np.maximum(peak, broken * lean)
        struck = np.maximum(broken, 0) + n["strikes"] * (1 - wide)
        harm += hurts(struck, wide, lean)
        good += n["helps"] * np.maximum(wide - broken, 0) * lean
        lean = np.where(broken == 0, lean * (1 + n["leans"] * wide), lean)
        broken = broken * (1 - n["heals"])
        broken = np.where(broken < 0.02, 0.0, broken)
    return {"wide": wide, "broken": broken, "lean": lean, "hidden": hidden}, harm, good, solved, new, peak


def sees(s):
    """What anybody can see: how much is broken, and how widely it is used."""
    return np.minimum((5 * s["broken"] * s["lean"]).astype(int), 11), np.minimum((5 * s["wide"]).astype(int), 4)


def learns(rng, n, told=False):
    """What each choice led to: harm and good, for each who is asked, in ordinary kinds and in those beyond everybody.

    Told: everybody knows from the start which kind it is, and those after him too.
    """
    k, shape = n["people"], (2, 4, 12, 5, 6)
    worth, count = np.zeros((2, *shape)), np.full(shape, 1e-9)
    for t in range(n["rounds"]):
        beyond, s, path = rng.random(k) < 0.5, begin(k, n), []
        for who in range(4):
            a, b = sees(s)
            # those who come after him are people of their time, who take it for ordinary as often as it was
            v = (worth[0] - worth[1])[:, who, a, b]
            v = v[beyond.astype(int), np.arange(k)] if told else n["beyond"] * v[1] + (1 - n["beyond"]) * v[0]
            asked = s["broken"] > 0
            act = np.where(rng.random(k) < max(0.15, 1 - t / 20), rng.integers(0, 6, k), np.argmin(np.round(v, 9), 1))
            act = np.where(asked, act, 0)
            s, harm, good, *_ = term(rng, s, act, beyond, n, n["months"])
            path.append((beyond.astype(int), a, b, act, asked, harm, good))
        _, harms, goods, *_ = term(rng, s, np.zeros(k, int), beyond, n, n["after"])
        for who in (3, 2, 1, 0):
            kind, a, b, act, asked, harm, good = path[who]
            at = (kind[asked], np.full(asked.sum(), who), a[asked], b[asked], act[asked])
            times = np.zeros(shape)
            np.add.at(times, at, 1)
            count += times
            for i, (now, rest) in enumerate(((harm, harms), (good, goods))):
                total = np.zeros(shape)
                np.add.at(total, at, (now + n["later"] * rest)[asked])
                worth[i] += (total - times * worth[i]) / count
            harms, goods = harms + harm, goods + good
    return worth


def chain(rng, worth, beyond, n, odds=(1, 1, 1, 1), cares=(1, 1, 1, 1), most=4, always=None, pulls=None, told=False):
    """The four, one after the other. Odds: what each has heard besides. Cares: what harm weighs with each. Most: how many may use a repair.
    Pulls: who takes it out everywhere if he is asked.

    The same random draws are used however they choose, so the same world can be lived through in many ways.
    """
    k, s = n["people"], begin(n["people"], n)
    kind, before, total, used, rows = np.full(k, beyond), np.ones(k), np.zeros((2, k)), np.zeros(k, int), []
    peak = np.full(k, n["first"])
    for who in range(4):
        a, b = sees(s)
        surer = (n["hidden_beyond"] / n["hidden"]) ** (n["others"] * (before - 1))
        o = n["beyond"] / (1 - n["beyond"]) * surer * odds[who]
        p = (np.full(k, float(beyond)) if told else o / (1 + o))[:, None]
        v = (cares[who] * worth[0] - worth[1])[:, who, a, b]
        v = np.round(p * v[1] + (1 - p) * v[0], 9)
        act = np.argmin(np.where((used >= most)[:, None] & np.isin(np.arange(6), (1, 2, 3)), 1e9, v), 1)
        if always is not None:
            act = np.full(k, always)
        if pulls == who:
            act = np.full(k, 4)
        asked = s["broken"] > 0
        act = np.where(asked, act, 0)
        hopes = v[:, 0] - v[np.arange(k), act]
        s, h, g, solved, new, top = term(rng, s, act, kind, n, n["months"])
        rows.append({"asked": asked, "act": act, "solved": solved, "new": new, "hopes": hopes})
        total += h, g
        used, before, peak = used + np.isin(act, (1, 2, 3)), before + (new > 0), np.maximum(peak, top)
    _, h, g, _, _, top = term(rng, s, np.zeros(k, int), kind, n, n["after"])
    return total[0] + h, total[1] + g, np.maximum(peak, top), rows


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    out, rng = {}, np.random.default_rng([131, seed])
    worth = learns(rng, n)
    best = learns(rng, {**n, "later": 1.0}, told=True)
    w = n["warned"]
    ways = {"free": {}, "leave": {"always": 0}, "out": {"always": 4}, **{f"most{i}": {"most": i} for i in range(4)},
            **{f"{x}_pulls": {"pulls": i} for i, x in enumerate(HOLDERS)},
            "call": {"odds": (1, w, w, w)},
            "question": {"odds": (1, 1, 1, n["reminded"]), "cares": (1, 1, 1, n["costs"])},
            "both": {"odds": (1, w, w, w * n["reminded"]), "cares": (1, 1, 1, n["costs"])}}
    for kind, beyond in (("beyond", True), ("ordinary", False)):
        for way, how in [*ways.items(), ("knows", {"told": True})]:
            harm, good, peak, rows = chain(np.random.default_rng([131, seed, 1]), best if way == "knows" else worth, beyond, n, **how)
            key = f"{way}_{kind}"
            out[f"harm_{key}"], out[f"net_{key}"] = harm.mean(), (harm - good).mean()
            out[f"worst_{key}"], out[f"catastrophe_{key}"] = peak.mean(), 100 * (peak > n["too_much"]).mean()
            if way == "free":
                for x, r in zip(HOLDERS, rows, strict=True):
                    asked = r["asked"]
                    fixes = asked & np.isin(r["act"], (1, 2, 3))
                    share = lambda what, of: float(100 * what[of].mean()) if of.any() else 0.0
                    out[f"asked_{x}_{kind}"] = 100 * asked.mean()
                    out[f"fixes_{x}_{kind}"], out[f"at_once_{x}_{kind}"] = share(fixes, asked), share(r["act"] == 3, asked)
                    out[f"out_{x}_{kind}"], out[f"solved_{x}_{kind}"] = share(r["act"] >= 4, asked), share(r["solved"], fixes)
                    failed = fixes & (r["new"] > 0)
                    out[f"size_{x}_{kind}"] = float(r["new"][failed].mean()) if failed.any() else 0.0
    for kind in ("beyond", "ordinary"):
        h = {way: out[f"harm_{way}_{kind}"] for way in ways}
        out[f"first_adds_{kind}"], out[f"second_adds_{kind}"] = h["most1"] - h["most0"], h["most2"] - h["most1"]
        out[f"third_adds_{kind}"], out[f"free_adds_{kind}"] = h["most3"] - h["most2"], h["free"] - h["leave"]
        out[f"call_spares_{kind}"], out[f"question_spares_{kind}"] = h["free"] - h["call"], h["free"] - h["question"]
        out[f"question_after_call_{kind}"] = h["call"] - h["both"]
    out["fix_pays_ordinary"] = out["net_leave_ordinary"] - out["net_free_ordinary"]
    out["fix_loses_beyond"] = out["net_free_beyond"] - out["net_leave_beyond"]
    out["knowing_better"] = min(out[f"net_{way}_beyond"] for way in ways) - out["net_knows_beyond"]
    out["grows"] = out["size_government_beyond"] - out["size_lab_beyond"]
    return {k: float(v) for k, v in out.items()}
