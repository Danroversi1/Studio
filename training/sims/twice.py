"""Would you trust him twice?

GPT's question after round 133: Mr X showed that he could repair it. Did he show that he understood it? Here only what people remember
differs, and never the world they are in.

Mr X's repair has worked, it was quiet for a while, and now something has happened that nobody can explain. There is one more crew, for half
a year. It can help those who are hit, take the thing out place by place, or be given to Mr X, so that he repairs it again.

What people know comes from earlier cases that they remember. Nearly all of them were ordinary: somebody could find the cause, and whoever had
repaired it once was often able to do it again. A few were like this one, beyond everybody. There a repair works only for somebody who
understands it, and even then something that came from elsewhere can come again. How much an ordinary case tells them about one that is
beyond everybody follows from the few that they know. We give them the weight that serves people with so few cases best, so when they still go
wrong it isn't because they reason badly.

The same recommendation and the same world, with three pasts: he repaired it, an equally able team repaired it, or it went away by itself.

Every number is assumed. Outside canon except that Mr X's repair works.
"""

import numpy as np

from . import another_event
from .another_event import ELSEWHERE, THING, view

OURS = {
    **another_event.OURS,
    "crew": 0.25, "stays": 6,     # how much the additional crew can do in a month, and for how many months
    "months": 24,                 # how long after the event we count
    "able": 0.5,                  # how many who are asked are good at repairing
    "understands": 0.15,          # how many understand what they repair
    "able_works": 0.85, "other_works": 0.45, "understands_works": 0.95,   # how often a repair works in an ordinary case
    "deep_works": 0.8, "deep_other": 0.1,         # and in one beyond everybody: for one who understands it, and for one who doesn't
    "knew": 0.8, "guessed": 0.25,                 # how often he had said beforehand what would come next: if he understands it, and if not
    "ordinary": 60,                               # how many ordinary cases they remember, for each past and each way of acting
    "deep_known": 3,                              # and how many beyond everybody, in all
    "people": 400,
}
HELP, OUT, CALL = 0, 1, 2
HE, TEAM, ITSELF = 0, 1, 2
DOUBTS = (0, 1, 3, 10, 30, 100)     # how many cases beyond everybody it takes until they count as much as everything ordinary


def at_the_event(rng, starts, n, k):
    """How far it has spread, how much people rely on it, and how long it was quiet, on the day it happens."""
    pick, quiet = rng.integers(0, len(starts["wide"]), k), rng.integers(1, 31, k)
    wide = starts["wide"][pick]
    wide = wide + n["widely"] * (1 - wide)
    lean = np.minimum(starts["lean"][pick], n["most"])
    for t in range(30):
        lean = np.where(t < quiet, lean + n["leans"] * wide * lean * np.maximum(1 - lean / n["most"], 0), lean)
    return {"wide": wide, "lean": lean, "quiet": quiet}


def after(rng, s, act, works, cause, stops, n, worth):
    """The months after it, by the rules of round 133, with one more crew. stops: whether a repair that works ends it for good."""
    wide, lean, quiet, k = s["wide"].copy(), s["lean"].copy(), s["quiet"], len(act)
    broken = np.where(cause == ELSEWHERE, 1.0, wide)
    again, due, came = np.ones(k, bool), np.zeros(k), np.ones(k, int)
    harm, good = np.zeros(k), np.zeros(k)
    dice = rng.random((n["months"], k))
    for t in range(n["months"]):
        crew = (t >= 1) & (t <= n["stays"])
        if t and t % n["every"] == 0:
            v = np.round(worth[view(t, np.ones(k, bool), came, quiet, {"broken": broken, "lean": lean, "wide": wide})], 9)
            due = np.where((v[:, 1] < v[:, 0]) & (wide > 0), wide, 0.0)
        ours = np.where((act == OUT) & crew, n["crew"] / lean, 0.0)
        gone = np.minimum(np.where(ours > 0, wide, due), ours + np.where(due > 0, np.maximum(n["hands"] - broken * lean, 0) / lean, 0.0))
        left = np.where(gone >= wide, 0.0, wide - gone)
        harm += n["back"] * gone * lean
        broken = np.where(gone > 0, broken * left / np.maximum(wide, 1e-12), broken)
        wide, due = left, np.maximum(due - gone, 0)
        broken = np.where((act == HELP) & crew, np.maximum(broken - n["crew"] / lean, 0), broken)
        he = (act == CALL) & (t == 2)
        broken = np.where(he, np.where(works, 0.0, np.maximum(broken, wide)), broken)
        again &= ~(he & works & stops)
        if t:
            event = again & (dice[t] < n["again"] * np.where(cause == THING, wide, 1.0))
            broken = np.where(event, np.where(cause == ELSEWHERE, 1.0, wide), broken)
            came += event
        harm += (broken + n["strikes"] * (1 - wide)) * lean * (1 + n["alone"] * wide)
        good += n["helps"] * np.maximum(wide - broken, 0) * lean
        lean = np.where(broken == 0, lean + n["leans"] * wide * lean * np.maximum(1 - lean / n["most"], 0), lean)
        broken = np.where(broken * (1 - n["heals"]) < 0.02, 0.0, broken * (1 - n["heals"]))
    return harm, harm - good


def someone(rng, past, k, n, tells=True):
    """Whoever is asked now, given what is known of the past. Only his own success says anything about him."""
    able, knows = rng.random((2, 8 * k)) < np.array([[n["able"]], [n["understands"]]])
    if past == HE and tells:
        kept = rng.random(8 * k) < np.where(knows, n["understands_works"], np.where(able, n["able_works"], n["other_works"]))
        able, knows = able[kept], knows[kept]
    return able[:k], knows[:k]


def case(rng, s, sure, past, act, deep, n, worth, tells=True):
    """Cases of one kind, lived through: what each cost, whether the repair worked, and whether he had said what would come."""
    k = len(act)
    able, knows = someone(rng, past, k, n, tells)
    foretold = rng.random(k) < np.where(knows, n["knew"], n["guessed"])
    long = np.digitize(s["quiet"], (6, 12, 24))
    if deep:
        cause = np.where(rng.random(k) < sure[1][long] / 100, THING, ELSEWHERE)
        works = rng.random(k) < np.where(knows, n["deep_works"], n["deep_other"])
        stops = cause == THING
    else:
        cause, stops = np.full(k, THING), np.ones(k, bool)
        works = rng.random(k) < np.where(knows, n["understands_works"], np.where(able, n["able_works"], n["other_works"]))
    harm, net = after(rng, s, act, works, cause, stops, n, worth)
    return {"harm": harm, "net": net, "works": works, "foretold": foretold}


def few_cases(rng, lived, size, people, usual):
    """For each person, how much more the few cases beyond everybody that they know cost than an ordinary one would have. Sum and number, by way of acting."""
    past, act, which = rng.integers(0, 3, (people, size)), rng.integers(0, 3, (people, size)), rng.integers(0, len(lived[1, HE, HELP]["net"]), (people, size))
    cost = np.stack([np.stack([lived[1, p, a]["net"] for a in range(3)]) for p in range(3)])[past, act, which]
    more = cost - usual[np.arange(people)[:, None], past, act]
    return np.stack([np.where(act == a, more, 0.0).sum(1) for a in range(3)], 1), np.stack([(act == a).sum(1) for a in range(3)], 1)


def shift(total, number, doubt):
    return total / np.maximum(number + doubt, 1e-9)


def best_doubt(rng, lived, n, people, ordinary):
    """The doubt with which people who know so few cases foretell others beyond everybody best."""
    usual = ordinary(people)
    total, number = few_cases(rng, lived, n["deep_known"], people, usual)
    truth = np.array([[lived[1, p, a]["net"].mean() for a in range(3)] for p in range(3)])
    errors = [((usual + shift(total, number, d)[:, None] - truth) ** 2).mean() for d in DOUBTS]
    return DOUBTS[int(np.argmin(np.round(errors, 9)))]


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = np.random.default_rng([133, seed])
    starts = another_event.inherited(rng, n)
    worth, sure = another_event.learns(rng, starts, n)
    rng = np.random.default_rng([134, seed])
    pool, people, tells = 1500, n["people"], params.get("tells", True)
    lived = {}
    for deep in (0, 1):
        for past in (HE, TEAM, ITSELF):
            for act in (HELP, OUT, CALL):
                s = at_the_event(rng, starts, n, pool)
                lived[deep, past, act] = case(rng, s, sure, past, np.full(pool, act), deep, n, worth, tells)
    def ordinary(size):
        return np.stack([np.stack([lived[0, p, a]["net"][rng.integers(0, pool, (size, n["ordinary"]))].mean(1) for a in range(3)], 1) for p in range(3)], 1)

    doubt = best_doubt(rng, lived, n, 2000, ordinary) if params.get("doubt") is None else params["doubt"]
    usual = ordinary(people)
    total, number = few_cases(rng, lived, n["deep_known"], people, usual)
    learned = shift(total, number, doubt)
    believed = usual + learned[:, None]      # people x past x act
    out = {"doubt": float(doubt)}
    # the one world in which all of them now decide, the same for every past: he did repair it
    truth = np.array([lived[1, HE, a]["net"].mean() for a in range(3)])
    harm = np.array([lived[1, HE, a]["harm"].mean() for a in range(3)])
    everyday = np.array([lived[0, HE, a]["net"].mean() for a in range(3)])
    for a, name in enumerate(("help", "out", "call")):
        out[f"harm_{name}"], out[f"net_{name}"], out[f"net_ordinary_{name}"] = harm[a], truth[a], everyday[a]
    for p, name in enumerate(("he", "team", "itself")):
        choice = np.argmin(np.round(believed[:, p], 9), 1)
        out[f"call_{name}"], out[f"out_{name}"], out[f"help_{name}"] = (100 * (choice == a).mean() for a in (CALL, OUT, HELP))
        out[f"costs_{name}"], out[f"harm_chosen_{name}"] = truth[choice].mean() - truth.min(), harm[choice].mean()
        out[f"hopes_{name}"] = (truth[CALL] - believed[:, p, CALL]).mean()
    out["works_ordinary"], out["works_deep"] = 100 * lived[0, HE, CALL]["works"].mean(), 100 * lived[1, HE, CALL]["works"].mean()
    # Johnny asks: what did you expect would happen next? They look at the cases in which the answer was the same.
    for deep, bag in ((0, "o"), (1, "d")):
        x = lived[deep, HE, CALL]
        out[f"works_{bag}_foretold"], out[f"works_{bag}_not"] = (100 * x["works"][x["foretold"] == f].mean() for f in (True, False))
    asked = np.zeros(people)
    chosen = {}
    for f in (True, False):
        same = lived[0, HE, CALL]["net"][lived[0, HE, CALL]["foretold"] == f]
        b = believed[:, HE].copy()
        b[:, CALL] = same[rng.integers(0, len(same), (people, n["ordinary"]))].mean(1) + learned[:, CALL]
        chosen[f] = np.argmin(np.round(b, 9), 1)
        out["call_foretold" if f else "call_not_foretold"] = 100 * (chosen[f] == CALL).mean()
        share = (lived[1, HE, CALL]["foretold"] == f).mean()
        real = truth.copy()
        real[CALL] = lived[1, HE, CALL]["net"][lived[1, HE, CALL]["foretold"] == f].mean()
        out["net_call_foretold" if f else "net_call_not"] = real[CALL]
        asked += share * real[chosen[f]]
    out["foretold"] = 100 * lived[1, HE, CALL]["foretold"].mean()
    before = truth[np.argmin(np.round(believed[:, HE], 9), 1)].mean()
    out["asking_spares"] = before - asked.mean()
    out["because_it_was_he"] = out["call_he"] - out["call_team"]
    out["because_repaired"] = out["call_he"] - out["call_itself"]
    out["harm_of_history"] = out["harm_chosen_he"] - out["harm_chosen_itself"]
    out["calling_costs"], out["calling_pays_ordinary"] = truth[CALL] - truth[OUT], everyday[OUT] - everyday[CALL]
    out["helping_costs"] = truth[HELP] - truth[OUT]
    out["foretold_still_costs"] = out["net_call_foretold"] - truth[OUT]
    return {x: float(v) for x, v in out.items()}
