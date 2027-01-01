"""Somebody is said to be looking into it, and Johnny hears nothing. When does he notice that nobody is coming?

In the_days_between.py a Johnny who counts on a review starts on the harm late, and later still if he takes a slow review
for a quick one. There he never learns from what doesn't happen. Here he does. The design is GPT's of December 28, 2026.

A review is quick, slow, or taken on by nobody. Johnny can't see which. Every week that the harm goes on, a message may
come or not. How much silence says depends on the office, and he knows its ways from cases he has seen to the end:

    reports     where somebody is on it, messages come; the quicker, the more
    muffled     messages come just as often whatever is going on
    backwards   an office that writes only when it is stuck: a quick review is a silent one

Each week he tries to end the harm, finds out why the warning was missing, or does neither. What a try costs him and does
to his shame is taken from what_he_does.py and the_days_between.py. The harm ends once, by whomever, and that he sees.

    frozen      keeps the belief of the first day
    calendar    knows how many weeks have passed without an end, and lets no message count
    reading     also counts the messages, and what their absence says (Bayes)
    shuffled    as reading, but the messages are those of another case
    asking      as reading, and he may ask outright whether anybody is on it. It costs him some courage, more if he is
                deeply ashamed, and gives him the truth
    informed    knows from the start: the most there is to gain

Belief moves as Bayes says; that is how he is built and no finding. The question is what it is worth, to him and to those
who are hurt. All of it is exact: no luck but who he is and what he has seen. Marie and the questions for a name are left
out, since round 94 found that they hardly touch when he starts. Outside canon, and every number is an assumption.
"""

import random
from math import comb

import numpy as np

from . import what_he_does as shame

ACTS = ("repair", "ask_why", "withdraw")
KINDS = ("quick", "slow", "nobody")
OFFICES = ("reports", "muffled", "backwards")
WAYS = ("frozen", "calendar", "reading", "shuffled", "asking", "informed")
LEVELS = shame.SHAME
SELF = 2 * LEVELS            # what is his own: knows why or not, and his shame
START = 3                    # doesn't know why, and as ashamed as in what_he_does.py
YEAR = 52                    # harm is counted for a year, since it may never end
OURS = {
    "harm": 0.5, "effort": 1.0, "effort_why": 0.5, "works": 0.20, "works_why": 0.50, "finds_why": 0.35,
    "quick": 0.40, "slow": 0.03,   # how often such a review ends the harm in a week
    "cases": 40,                   # earlier cases of this office that he has seen to the end
    "asks": 0.3,                   # what it costs him to ask, beside facing it
    "patience": 0.97,
    "weeks": 20,                   # after this he keeps the belief he has
}


def train(params, seeds, state):
    """Everybody comes with a past of their own."""
    return state


def office(draw, ways, n):
    """How this office is, and what Johnny made of its earlier cases. The luck is the same for each kind of office."""
    luck = [draw.random() for _ in KINDS]
    span = {"reports": ((.6, .9), (.3, .6), (0, .1)), "muffled": ((.2, .6),) * 3,
            "backwards": ((0, .15), (.5, .9), (.5, .9))}[ways]
    writes = np.array([low + (high - low) * (luck[0] if ways == "muffled" else luck[k]) for k, (low, high) in enumerate(span)])
    weights = np.array([0.15 + draw.random() for _ in KINDS])
    share = weights / weights.sum()
    counts, seen = np.ones(3), np.ones((3, 2)) * (0.5, 1.0)
    for _ in range(n["cases"]):
        kind = draw.choices(range(3), share)[0]
        counts[kind] += 1
        for _ in range(3):   # three weeks of each case that he remembers
            seen[kind] += (draw.random() < writes[kind], 1)
    return {"share": share, "writes": writes}, {"share": counts / counts.sum(), "writes": seen[:, 0] / seen[:, 1]}


def his_week(he, works, n):
    """While the harm goes on: what each choice does to him if his try ends it, if it doesn't, and what the week is worth."""
    ended, goes_on, worth = np.zeros((3, SELF, SELF)), np.zeros((3, SELF, SELF)), np.zeros((3, SELF))
    for why in range(2):
        for level in range(LEVELS):
            here, deep = why * LEVELS + level, level / (LEVELS - 1)
            for a, act in enumerate(ACTS):
                pays = {"repair": n["effort"], "ask_why": n["effort_why"]}.get(act, 0.0) + he["faces"] * deep * (act != "withdraw")
                worth[a, here] = -deep - pays - he["others"] * n["harm"]
                roads = [(goes_on, why, 1.0, 0.0, 0.0)]
                if act == "repair":
                    p = works[why]
                    roads = [(ended, why, p, he["eases"], 0.0), (goes_on, why, 1 - p, 0.0, he["grows"])]
                elif act == "ask_why" and not why:
                    roads = [(goes_on, 1, n["finds_why"], 0.0, 0.0), (goes_on, 0, 1 - n["finds_why"], 0.0, 0.0)]
                for where, knows, p, ease, worse in roads:
                    for then, q in shame.moods(level, ease, worse, shame.OURS["time"]):
                        where[a, here, knows * LEVELS + then] += p * q
    return ended, goes_on, worth


def afterwards(n):
    """What the time after the harm has ended is worth: his shame wears off by itself."""
    move, worth = np.zeros((SELF, SELF)), np.zeros(SELF)
    for s in range(SELF):
        why, level = divmod(s, LEVELS)
        worth[s] = -level / (LEVELS - 1)
        for then, q in shame.moods(level, 0.0, 0.0, shame.OURS["time"]):
            move[s, why * LEVELS + then] += q
    return np.linalg.solve(np.eye(SELF) - n["patience"] * move, worth)


def stationary(steps, over, ends, n):
    """The best he can do if a review ends the harm that often, week after week, and he learns nothing more."""
    ended, goes_on, worth = steps
    rows, ahead = np.arange(SELF), np.zeros(SELF)
    gains = worth + n["patience"] * (ended @ over + ends * goes_on @ over)
    stays = n["patience"] * (1 - ends) * goes_on
    for _ in range(50):
        does = (gains + stays @ ahead).argmax(axis=0)
        new = np.linalg.solve(np.eye(SELF) - stays[does, rows], gains[does, rows])
        if np.abs(new - ahead).max() < 1e-10:
            break
        ahead = new
    return new, does


def beliefs(view, hazards, n, messages=True):
    """What he believes after so many weeks and messages: [week, messages, kind]."""
    b = np.zeros((n["weeks"] + 1, n["weeks"] + 1, 3))
    for week in range(n["weeks"] + 1):
        for m in range(week + 1):
            says = view["writes"] ** m * (1 - view["writes"]) ** (week - m) if messages else 1.0
            now = view["share"] * (1 - hazards) ** week * says
            b[week, m] = now / now.sum()
    return b


def plan(steps, over, view, hazards, n, way):
    """What he does after every week and number of messages: [week, messages, himself]. And where he would ask."""
    ended, goes_on, worth = steps
    weeks, reads = n["weeks"], way in ("reading", "asking")
    b = beliefs(view, hazards, n, reads)
    does, asks = np.zeros((weeks + 1, weeks + 1, SELF), dtype=int), np.zeros((weeks + 1, weeks + 1, SELF), dtype=bool)
    knows = [stationary(steps, over, h, n)[0] for h in hazards]
    ahead = np.zeros((weeks + 1, SELF))
    for m in range(weeks + 1):
        ahead[m], does[weeks, m] = stationary(steps, over, float(b[weeks, m] @ hazards), n)
    for week in reversed(range(weeks)):
        now = np.zeros((weeks + 1, SELF))
        for m in range(week + 1):
            p = b[week, m]
            later = p @ hazards
            lives = p * (1 - hazards)
            writes = view["writes"] if reads else np.zeros(3)
            then = (lives @ writes) * ahead[m + 1] + (lives @ (1 - writes)) * ahead[m]
            q = worth + n["patience"] * (ended @ over + goes_on @ (later * over + then))
            does[week, m], now[m] = q.argmax(axis=0), q.max(axis=0)
            if way == "asking":
                told = worth - n["price"] + n["patience"] * (ended @ over + goes_on @ (later * over + lives @ np.array(knows)))
                asks[week, m] = told.max(axis=0) > now[m]
                does[week, m] = np.where(asks[week, m], told.argmax(axis=0), does[week, m])
                now[m] = np.maximum(now[m], told.max(axis=0))
        ahead = now
    return does, asks


def follows(steps, over, does, ends, n):
    """What really follows if he keeps to one plan: what it is worth, and the weeks of harm in the next 0, 1, 2... weeks."""
    ended, goes_on, worth = steps
    rows = np.arange(SELF)
    e, g = ended[does, rows], goes_on[does, rows]
    his = np.linalg.solve(np.eye(SELF) - n["patience"] * (1 - ends) * g, worth[does, rows] + n["patience"] * (e + ends * g) @ over)
    on, total = np.ones(SELF), [np.zeros(SELF)]
    for _ in range(YEAR):
        total.append(total[-1] + on)
        on = (1 - ends) * g @ on
    return his, total


def lives(steps, over, does, asks, kind, hazards, writes, n, first=None):
    """What really follows for one kind of review: worth to him, weeks of harm, and when he first works on it."""
    ended, goes_on, worth = steps
    weeks, rows, ends = n["weeks"], np.arange(SELF), hazards[kind]
    told_does = stationary(steps, over, ends, n)[1]
    told_his, told_harm = follows(steps, over, told_does, ends, n)
    where = np.zeros((weeks + 1, SELF))
    where[0, START] = 1.0
    his, harm, asked, idle, notyet = 0.0, 0.0, 0.0, 0.0, where.copy()
    for week in range(weeks):
        late, then, wait = n["patience"] ** week, np.zeros_like(where), np.zeros_like(where)
        for m in range(week + 1):
            here = where[m]
            a = does[week, m]
            harm += here.sum()
            his += late * here @ (worth[a, rows] - n["price"] * asks[week, m])
            his += late * n["patience"] * here @ ((ended[a, rows] + ends * goes_on[a, rows]) @ over)
            on = (1 - ends) * goes_on[a, rows]
            knows = (here * asks[week, m]) @ on
            asked += (here * asks[week, m]).sum()
            his += late * n["patience"] * knows @ told_his
            harm += knows @ told_harm[YEAR - week - 1]
            stay = (here * ~asks[week, m]) @ on
            then[m + 1] += writes[kind] * stay
            then[m] += (1 - writes[kind]) * stay
            # still waiting: he hasn't worked on it in any week so far
            w = notyet[m] * (a == ACTS.index("withdraw"))
            idle += w.sum()
            s = (w * ~asks[week, m]) @ on
            wait[m + 1] += writes[kind] * s
            wait[m] += (1 - writes[kind]) * s
        where, notyet = then, wait
    for m in range(weeks + 1):
        a, b = follows(steps, over, does[weeks, m], ends, n)
        his += n["patience"] ** weeks * where[m] @ a
        harm += where[m] @ b[YEAR - weeks]
    return his, harm, asked, idle


def forecasts(true, view, hazards, n, weeks=8):
    """How far off he is, over the first weeks, on whether the review ends it in the next: Brier, times a thousand."""
    off = dict.fromkeys(("frozen", "calendar", "reading"), 0.0)
    total, first = 0.0, float(view["share"] @ hazards)
    read, plain = beliefs(view, hazards, n), beliefs(view, hazards, n, False)
    for kind in range(3):
        h, w = hazards[kind], true["writes"][kind]
        for week in range(weeks):
            for m in range(week + 1):
                p = true["share"][kind] * (1 - h) ** week * comb(week, m) * w ** m * (1 - w) ** (week - m)
                total += p
                for way, says in (("frozen", first), ("calendar", plain[week, 0] @ hazards), ("reading", read[week, m] @ hazards)):
                    off[way] += p * (h * (1 - says) ** 2 + (1 - h) * says ** 2)
    return {way: 1000 * x / total for way, x in off.items()}


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    he, his = shame.johnny(seed, {**shame.OURS, "harm": n["harm"]})
    handy = his["works"] / shame.OURS["works"]
    works = (n["works"], n["works_why"])
    truly = his_week(he, works, n)
    thinks = his_week({**he, "eases": his["eases"], "grows": his["grows"]}, tuple(min(handy * w, 0.95) for w in works), n)
    over, hazards = afterwards(n), np.array([n["quick"], n["slow"], 0.0])
    n["price"] = n["asks"] + he["faces"] * np.tile(np.arange(LEVELS) / (LEVELS - 1), 2)
    out, plans = {}, {}
    for ways in OFFICES:
        true, view = office(random.Random(f"reads-the-silence/{seed}"), ways, n)
        lived = {}
        for way in WAYS:
            if way == "shuffled":
                does, asks = plans[ways, "reading"]
            elif way == "frozen":
                does = np.broadcast_to(stationary(thinks, over, float(view["share"] @ hazards), n)[1],
                                       (n["weeks"] + 1, n["weeks"] + 1, SELF))
                asks = np.zeros(does.shape, dtype=bool)
            elif way != "informed":
                does, asks = plan(thinks, over, view, hazards, n, way)
            each = []
            for kind in range(3):
                if way == "informed":
                    does = np.broadcast_to(stationary(thinks, over, hazards[kind], n)[1], (n["weeks"] + 1, n["weeks"] + 1, SELF))
                    asks = np.zeros(does.shape, dtype=bool)
                if way == "shuffled":   # the messages of a case drawn anew
                    each.append(sum(true["share"][other] * np.array(lives(truly, over, does, asks, kind, hazards,
                                    np.full(3, true["writes"][other]), n)) for other in range(3)))
                else:
                    each.append(np.array(lives(truly, over, does, asks, kind, hazards, true["writes"], n)))
            plans[ways, way] = does, asks
            lived[way] = np.array(each)
            whole = true["share"] @ lived[way]
            for name, x in zip(("his", "weeks", "asked"), whole, strict=False):
                out[f"{name}_{way}_{ways}"] = x * (100 if name == "asked" else 1)
            out[f"weeks_nobody_{way}_{ways}"], out[f"idle_nobody_{way}_{ways}"] = lived[way][2][1], lived[way][2][3]
        for other in ("calendar", "shuffled", "frozen"):
            out[f"over_{other}_{ways}"] = out[f"his_reading_{ways}"] - out[f"his_{other}_{ways}"]
            out[f"saves_{other}_{ways}"] = out[f"weeks_{other}_{ways}"] - out[f"weeks_reading_{ways}"]
        nobody = {way: out[f"weeks_nobody_{way}_{ways}"] for way in WAYS}
        out[f"clock_saves_{ways}"], out[f"silence_saves_{ways}"] = (nobody["frozen"] - nobody["calendar"],
                                                                    nobody["calendar"] - nobody["reading"])
        out[f"room_{ways}"] = out[f"his_informed_{ways}"] - out[f"his_calendar_{ways}"]
        out[f"asking_{ways}"] = out[f"his_asking_{ways}"] - out[f"his_reading_{ways}"]
        out[f"asking_saves_{ways}"] = out[f"weeks_reading_{ways}"] - out[f"weeks_asking_{ways}"]
        off = forecasts(true, view, hazards, n)
        out[f"brier_{ways}"] = off["calendar"] - off["reading"]
        does = plans[ways, "reading"][0]
        for m, name in ((0, "silence"), (4, "messages")):
            out[f"works_{name}_{ways}"] = 100.0 * (does[4, m, START] != ACTS.index("withdraw"))
        out[f"works_first_{ways}"] = 100.0 * (does[0, 0, START] != ACTS.index("withdraw"))
    out["silence_moves"] = out["works_silence_reports"] - out["works_messages_reports"]
    out["silence_soothes"] = out["works_silence_reports"] - out["works_silence_backwards"]
    return out
