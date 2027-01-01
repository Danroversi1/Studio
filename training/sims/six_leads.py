"""All six leads in one world, where whoever is asked decides for themselves. Does learning still pay each of them?

The season of sims/a_season.py, with three things changed:
    more people      anybody can only ask those they really know, and not everybody knows everybody
    a real yes       whoever is asked weighs how much it would help, how close they are, what their own hour is worth just now, and what
                     they expect to get from that person in return. How much each of these counts differs from person to person, and
                     from one stretch of life to the next around a core of their own
    a real past      twelve stretches of thirty days, lived in this same world, before the season begins

Whoever asks sees five things: does much depend on it, have I helped them lately, can it wait, have they turned me down lately, is it
nearly done. They don't see the other's day. What they expect is learned from answers, as in rounds 139 to 141.

Settings (`cast`): "three" and "ring" (six, everybody knows two) are for comparison, "leads" are the six of the film with their ties.
With `given=True` and three people it is round 141 again, to the last digit. Closeness, ties, sums and every number are ours. Outside canon.
"""

import functools
import json

import numpy as np

from sims import a_season as old
from sims import long_lives as before
from sims.a_season import AFTER, PLACES, TRIES, pays, takes, willing
from sims.kept_lives import X, logit, odds
from sims.long_lives import chance

LEADS = ("johnny", "marie", "ilya", "armand", "jacques", "newscaster")
CASTS = {      # who knows whom, and how close they are
    "three": (3, {(0, 1): 1.0, (0, 2): 1.0, (1, 2): 1.0}),
    "ring": (6, {(j, (j + 1) % 6): 1.0 for j in range(6)}),
    "leads": (6, {(0, 1): 1.8, (0, 2): 1.2, (1, 2): 1.0, (0, 3): 0.7, (0, 4): 0.7, (3, 4): 0.9, (0, 5): 1.1}),
}
# The same, and everybody has somebody outside: a colleague who helps now and then, asks for nothing and learns nothing.
CASTS["open"] = (12, CASTS["leads"][1] | {(j, j + 6): 0.7 for j in range(6)})
OURS = {
    **old.OURS,
    "cast": "leads",
    "given": False,
    "past": 30,          # days in each stretch
    "ready": -0.7,       # how ready anybody is, before anything else counts
    "need": 0.8,         # how much it counts what the help is worth to the other, times how close they are
    "price": 1.0,        # and what the hour is worth to themselves
    "back": 1.5,         # and what they expect in return
    "differ": 0.5,       # how far people differ in each of these
    "hour_now": 0.75,    # what an hour is worth to somebody on an average day, for those who know them but not their day
    "outside": 0.35,     # each of an outsider's two hours is free so often
    "teachers": 60,      # worlds from which a group learned what people are like
}
MANY = 110
SHIFTS = (-1.5, -1.0, -0.5, 0.0, 0.5)
BLOCK = 160            # lives in one scored history
ODD = 11               # not much depends on it, helped lately, urgent, refused lately, nearly done
TYPICAL = np.array([1.0, 0, 0, 0, 0, 0])
COUNTS = (*old.COUNTS, "effect", "miss", "tells", "stops", "otherwise")


@functools.lru_cache(maxsize=8)
def ties(cast):
    """For everybody: whom they know, in the order of the cast (-1 where there is nobody), the place each has there, and closeness."""
    m, pairs = CASTS[cast]
    close = np.zeros((m, m))
    for (a, b), c in pairs.items():
        close[a, b] = close[b, a] = c
    knows = [np.nonzero(row)[0] for row in close]
    reach = np.full((m, max(map(len, knows))), -1)
    place = np.full((m, m), -1)
    for i, who in enumerate(knows):
        reach[i, :len(who)] = who
        place[i, who] = np.arange(len(who))
    return reach, place, close


def pairs_of(cast):
    reach = ties(cast)[0]
    return [(i, k) for i in range(min(len(reach), 6)) for k in range(reach.shape[1]) if reach[i, k] >= 0]


# The world outside them.

def one_world(i, n):
    rng = np.random.default_rng([142, i])
    m, days = CASTS[n["cast"]][0], n["stretches"] * n["past"] + n["days"] + AFTER
    shape = (m, PLACES, MANY)
    steps = rng.integers(2, 8, shape)
    core, bent = rng.normal(size=(m, 1, 4)), rng.normal(size=(m, n["stretches"] + 1, 4))
    r = rng.choice(before.WORLDS[n["world"]], m)[:, None, None]
    gap, busy = 1 + rng.poisson(n["gap"], shape), np.full((m, 1, 1), n["free"])
    gap[6:], busy[6:] = 10 ** 6, n["outside"]             # outsiders have nothing under way here
    return {
        "steps": steps,
        "worth": steps * rng.lognormal(0, 0.5, shape),
        "time": np.ceil(steps * n["slack"] * rng.uniform(1.5, 5, shape)).astype(int) + 2,
        "stuck_at": np.where(rng.random(shape) < n["stuck"], np.floor(rng.random(shape) * steps).astype(int), -1),
        "gap": gap,
        "free": (rng.random((m, days, 2)) < busy).sum(2),
        "first": rng.random((m, days)),
        "luck": rng.random((*shape, ties(n["cast"])[0].shape[1], TRIES)),
        "is": r * core + (1 - r ** 2) ** 0.5 * bent,       # readiness, and what need, their own hour and a return mean to them
    }


def worlds(ids, n):
    each = [one_world(i, n) for i in ids]
    return {k: np.stack([w[k] for w in each]) for k in each[0]}


def born(m, people, w):
    return {"day": 0, **{k: np.zeros((m, people, PLACES), int) for k in ("k", "left", "due", "tries", "stuck", "came")},
            "begins": w["gap"][:, :, :, 0] - 1, "under": np.zeros((m, people, PLACES), bool),
            "helped": np.full((m, people, people), -99), "refused": np.full((m, people, people), -99)}


def copy(state):
    return {k: v.copy() if isinstance(v, np.ndarray) else v for k, v in state.items()}


# Days.

def live(w, n, state, minds, ways, until, people, shift=0.0, new_until=None, changed=None):
    """From the day in `state` to `until`. `minds`: what each holds of those they know. `people`: what is known of people, for the rule.

    Returns what they did in these days, what became of their things, what they hold, where they stand, and every day's answers."""
    now, (b, s) = copy(state), (minds[0].copy(), minds[1].copy())
    m, count = w["steps"].shape[:2]
    reach, place_of, close = ties(n["cast"])
    can = reach >= 0
    given = n["given"]
    learns = np.array([x == "learning" for x in ways])
    rows, who, place = np.ogrid[:m, :count, :PLACES]
    far = w["steps"].shape[3]
    k, left, due, tries, stuck, came, begins, under = (now[x] for x in ("k", "left", "due", "tries", "stuck", "came", "begins", "under"))
    t = {key: np.zeros((m, count)) for key in COUNTS}
    asked_of = np.zeros((m, count, count), int)
    ended = np.zeros((m, count, PLACES, far), int)
    log, seen = [], []

    def ends(which, how, day):
        a, i, p = np.nonzero(which)
        ended[a, i, p, k[which]] = how
        under[which] = False
        k[which] += 1
        begins[which] = day + w["gap"][rows, who, place, np.minimum(k, far - 1)][which]

    for day in range(now["day"], until):
        new = ~under & (begins <= day) & (k < far)
        if new_until is not None:
            new &= day < new_until
        at_now = (rows, who, place, np.minimum(k, far - 1))
        left[new], due[new] = w["steps"][at_now][new], day + w["time"][at_now][new]
        stuck[new], tries[new], came[new] = 0, 0, 0
        under |= new
        t["begun"] += new.sum(2)
        value, stop = w["worth"][at_now], w["stuck_at"][at_now]
        rest = due - day
        stuck = np.where(under & (stuck == 0) & (stop >= 0) & (w["steps"][at_now] - left >= stop), 1, stuck)
        by_self, go_on = pays(value, left + n["alone"], rest, n), pays(value, left, rest, n)
        gain = go_on - np.maximum(by_self, 0)
        if given:
            at = np.broadcast_to(w["at"][at_now][..., None], (m, count, PLACES, reach.shape[1]))
            true = likely = np.stack([chance(w["bears"][:, :, j], at[..., 0]) for j in range(reach.shape[1])], axis=-1)
        else:
            whom = np.maximum(reach, 0)
            signs = [gain > 2, (day - now["helped"][:, np.arange(count)[:, None], whom] <= 14)[:, :, None], rest - left / 0.6 > 4,
                     (day - now["refused"][:, np.arange(count)[:, None], whom] <= 7)[:, :, None], left <= 2]
            signs = [np.broadcast_to(x[..., None] if x.shape == gain.shape else x, (m, count, PLACES, reach.shape[1])) for x in signs]
            at = sum(x.astype(int) * 2 ** (4 - j) for j, x in enumerate(signs))
            # How each of those who could be asked would weigh it. Their own hour: what it would add to what they have under way today.
            has = under & (stuck != 1) & (left > 0)
            hour = n["hour"] + np.where(has, value * (odds((0.6 * rest - left + 1) / 1.5) - odds((0.6 * rest - left) / 1.5)), 0).max(2)
            trait = w["is"][:, :, min(day // n["past"], n["stretches"])] * n["differ"]
            back = np.stack([willing(b[:, whom[i], place_of[whom[i], i]], s[:, whom[i], place_of[whom[i], i]], TYPICAL)[0]
                             for i in range(count)], axis=1)          # what the one asked expects of the one who asks
            lean = (n["ready"] + trait[..., 0][:, whom] + n["back"] * (1 + trait[..., 3][:, whom]) * (2 * back - 1))[:, :, None]
            wish = (n["need"] * (1 + trait[..., 1][:, whom]) * close[np.arange(count)[:, None], whom])[:, :, None] * gain[..., None]
            cost = n["price"] * (1 + trait[..., 2][:, whom])
            true = odds(lean + wish - (cost * hour[:, whom])[:, :, None])
            likely = odds(lean + wish - (cost * n["hour_now"])[:, :, None])
            # Somebody who sees everybody's day, but knows them only as people in their place usually are.
            theirs = (w["free"][:, :, day][:, whom] > 0)[:, :, None]
            day_only = -n["price"] * (hour[:, whom] - n["hour_now"])[:, :, None]
        x = X[at]
        held, _ = willing(b[:, :, None], s[:, :, None], x)
        flat, _ = willing(people["middle"][None, :, None], people["wide"][None, :, None], x)
        flat = odds(logit(np.clip(flat, 1e-9, 1 - 1e-9)) + shift)
        views = {"knowing": odds(logit(np.clip(likely, 1e-9, 1 - 1e-9)) + shift) if shift else likely, "rule": flat}
        if not given:
            views |= {"days": odds(logit(np.clip(flat, 1e-9, 1 - 1e-9)) + day_only) * theirs, "all": true * theirs}
        p = np.stack([views.get(ways[i], held)[:, i] for i in range(count)], axis=1)
        p = np.where((tries[..., None] < TRIES) & can[None, :, None], p, 0)
        which, best = p.argmax(-1), p.max(-1)
        ask = best * go_on + (1 - best) * np.maximum(pays(value, left + n["alone"], rest - 1, n), 0) - n["asking"]
        held_up = under & (stuck == 1)
        go = held_up & (ask > np.maximum(by_self, 0))
        self_ = held_up & ~go & (by_self > 0)
        drop = (held_up & ~go & ~self_) | (under & (stuck != 1) & (go_on <= 0))
        left += n["alone"] * self_
        stuck = np.where(self_, 2, stuck)
        t["alone"] += self_.sum(2)
        t["dropped"] += drop.sum(2)
        ends(drop, 3, day)
        if not given:           # would somebody who knows them decide otherwise here than somebody who knows people?
            told = []
            for v in (flat, likely):
                v = np.where((tries[..., None] < TRIES) & can[None, :, None], v, 0)
                a = v.max(-1) * go_on + (1 - v.max(-1)) * np.maximum(pays(value, left + n["alone"], rest - 1, n), 0) - n["asking"]
                told.append(np.where(a > np.maximum(by_self, 0), 2 + v.argmax(-1), by_self > 0))
            t["stops"] += held_up.sum(2)
            t["otherwise"] += (held_up & (told[0] != told[1])).sum(2)
        lead = np.where(go, ask - np.maximum(by_self, 0), -1.0)
        one, asks = lead.argmax(2), lead.max(2) > 0
        hours = w["free"][:, :, day].copy()
        turn = np.argsort(w["first"][:, :, day], axis=1)
        for j in range(count):
            i = turn[:, j]
            row = np.nonzero(asks[np.arange(m), i])[0]
            i = i[row]
            pl = one[row, i]
            t2 = which[row, i, pl]
            whom2, c = reach[i, t2], at[row, i, pl, t2]
            free = hours[row, whom2] > 0
            sure = true[row, i, pl, t2]
            yes = w["luck"][row, i, pl, np.minimum(k[row, i, pl], far - 1), t2, tries[row, i, pl]] < sure
            helped = free & yes
            hours[row[helped], whom2[helped]] -= 1
            t["gave"][row[helped], whom2[helped]] += 1
            t["effect"][row[helped], whom2[helped]] += gain[row, i, pl][helped]
            stuck[row[helped], i[helped], pl[helped]] = 2
            came[row[helped], i[helped], pl[helped]] = whom2[helped] + 1
            tries[row[free], i[free], pl[free]] += 1
            now["helped"][row[helped], whom2[helped], i[helped]] = day
            no = free & ~yes
            now["refused"][row[no], i[no], whom2[no]] = day
            asked_of[row, i, whom2] += 1
            t["asked"][row, i] += 1
            t["refused"][row, i] += no
            t["busy"][row, i] += ~free
            t["tells"][row, i] += free
            t["miss"][row, i] += free * (held[row, i, pl, t2] - sure) ** 2
            if len(row):
                log.append(np.stack([np.full(len(row), day), row, i, t2, c, np.where(free, np.where(yes, 1, 0), 2)], axis=1))
            take = free & learns[i]
            rr, ii, tt = row[take], i[take], t2[take]
            if len(rr):
                b[rr, ii, tt], s[rr, ii, tt] = takes(b[rr, ii, tt], s[rr, ii, tt], X[c[take]], yes[take].astype(float))
        for _ in range(2):
            todo = under & (stuck != 1) & (left > 0)
            urge = np.where(todo, value / np.maximum(left, 1) * odds((0.6 * (due - day) - left) / 1.5), -1.0)
            pick = urge.argmax(2)
            works = (hours > 0) & (urge.max(2) > 0)
            a, i = np.nonzero(works)
            left[a, i, pick[works]] -= 1
            hours -= works
            t["hours"] += works
            stuck = np.where(under & (stuck == 0) & (stop >= 0) & (w["steps"][at_now] - left >= stop) & (left > 0), 1, stuck)
        done = under & (left <= 0)
        t["done"] += done.sum(2)
        t["own"] += (value * done).sum(2)
        for j in range(count):
            t["care"][:, j] += n["care"] * (value * (done & (came == j + 1))).sum((1, 2))
        ends(done, 1, day)
        late = under & (day >= due)
        t["late"] += late.sum(2)
        ends(late, 2, day)
        if changed is not None:
            seen.append(changed(k, left, due, stuck, b, s))
    now |= {"day": until, "stuck": stuck}
    cared = t["care"] if given else n["care"] * t["effect"]      # not what the thing was worth, but what the help added to it
    t["worth"] = t["own"] + cared - n["hour"] * (t["hours"] + t["gave"]) - n["asking"] * t["asked"]
    return {"t": t, "ended": ended, "minds": (b, s), "state": now, "answers": np.concatenate(log) if log else np.zeros((0, 6), int),
            "asked_of": asked_of, "seen": seen}


# What a stretch leaves behind, when the number of answers differs from pair to pair.

def gathered(answers, m, i, k):
    """The answers that `i` got from the `k`-th they know, side by side: circumstances, yes or no, and which places are filled."""
    mine = answers[(answers[:, 2] == i) & (answers[:, 3] == k) & (answers[:, 5] < 2)]
    order = np.argsort(mine[:, 1], kind="stable")
    mine = mine[order]
    where = np.arange(len(mine)) - np.searchsorted(mine[:, 1], mine[:, 1])
    size = max(where.max(initial=0) + 1, 1)
    at, yes, there = np.zeros((m, size), int), np.zeros((m, size)), np.zeros((m, size))
    at[mine[:, 1], where], yes[mine[:, 1], where], there[mine[:, 1], where] = mine[:, 4], mine[:, 5], 1
    return at, yes, there


def weigh(at, did, there, middle, width, steps=8):
    pull, x = np.linalg.inv(width), X[at]
    b = np.tile(middle, (len(at), 1))
    for _ in range(steps):
        p = odds((x * b[:, None]).sum(2))
        slope = ((there * (did - p))[..., None] * x).sum(1) - (b - middle) @ pull
        bend = np.einsum("nof,no,nog->nfg", x, there * p * (1 - p), x) + pull
        b = b + np.linalg.solve(bend, slope[..., None])[..., 0]
    return b, np.linalg.inv(bend)


def remembers(at, did, there, knows):
    b, unsure = weigh(at, did, there, knows["middle"], np.diag(knows["width"]))
    sure = np.linalg.inv(unsure)
    return np.round(np.hstack([before.upper(sure - np.diag(1 / knows["width"])), np.einsum("nfg,ng->nf", sure, b - knows["middle"])]), before.SAVED)


def minds_from(memories, knows, cast, m):
    """What everybody expects of everybody they know in the next stretch, from what the earlier ones left behind."""
    reach = ties(cast)[0]
    b, s = np.zeros((m, *reach.shape, 6)), np.tile(np.eye(6), (m, *reach.shape, 1, 1))
    for i, k in pairs_of(cast):
        b[:, i, k], s[:, i, k] = old.opens(np.stack(memories[i, k], axis=1) if memories[i, k] else np.zeros((m, 0, 27)), knows[i, k])
    return b, s


def past(w, n, knows):
    """Twelve stretches of life in this world, everybody learning. Before each, they put together what the earlier ones left behind."""
    m, count = w["steps"].shape[:2]
    state, memories = born(m, count, w), {pair: [] for pair in pairs_of(n["cast"])}
    everything = []
    for j in range(n["stretches"]):
        minds = minds_from(memories, knows, n["cast"], m)
        out = live(w, n, state, minds, ["learning"] * count, (j + 1) * n["past"], flat_people(knows, n["cast"]))
        state = out["state"]
        everything.append(out["answers"])
        for (i, k), kept in memories.items():
            kept.append(remembers(*gathered(out["answers"], m, i, k), knows[i, k]))
    return state, memories, everything


def flat_people(knows, cast):
    """What is known of people in each place, without knowing the person."""
    reach = ties(cast)[0]
    middle, wide = np.zeros((*reach.shape, 6)), np.tile(np.eye(6), (*reach.shape, 1, 1))
    for pair in pairs_of(cast):
        middle[pair], wide[pair] = knows[pair]["middle"], np.diag(knows[pair]["width"])
    return {"middle": middle, "wide": wide}


def of_people(everything, m, i, k):
    """What the answers in many lives say of people in this place: the usual, how far they differ, and how consistent they are."""
    rows = [gathered(a, m, i, k) for a in everything]
    size = max(r[0].shape[1] for r in rows)
    at, did, there = (np.concatenate([np.pad(r[j], ((0, 0), (0, size - r[j].shape[1]))) for r in rows]) for j in range(3))
    middle, width = np.zeros(6), np.ones(6)
    for _ in range(15):
        b, unsure = weigh(at, did, there, middle, np.diag(width), 5)
        middle = b.mean(0)
        width = ((b - middle) ** 2 + np.einsum("nff->nf", unsure)).mean(0) + 0.01
    knows = {"middle": np.round(middle, before.SAVED), "width": np.round(width, before.SAVED)}
    mind = before.begins(m, knows)
    for r in rows:
        mind = before.takes_in(mind, remembers(*r, knows), knows)
    usual, fit = np.full(len(before.TRIES), 1 / len(before.TRIES)), before.fits(mind, knows)
    for _ in range(200):
        usual = before.weighted(usual, fit).mean(0)
    return knows | {"consistent": np.round(usual, before.SAVED)}


@functools.lru_cache(maxsize=64)
def _learned(group, made):
    """A first generation knows nothing of people. A second learned from it, and it is from the second that this group learned."""
    n = dict(made)
    blank = {"middle": np.zeros(6), "width": np.ones(6), "consistent": np.full(len(before.TRIES), 1 / len(before.TRIES))}
    knows = {pair: blank for pair in pairs_of(n["cast"])}
    for generation in (0, 1):
        ids = [10 ** 9 + group * 1000 + generation * 500 + j for j in range(n["teachers"])]
        everything = past(worlds(ids, n), n, knows)[2]
        knows = {(i, k): of_people(everything, len(ids), i, k) for i, k in knows}
    return knows


def learned(group, n):
    return _learned(group, tuple(sorted(n.items())))


def ready(ids, n, group):
    """Lives up to the morning on which the season begins."""
    knows, w = learned(group, n), worlds(ids, n)
    state, memories, _ = past(w, n, knows)
    return w, state, minds_from(memories, knows, n["cast"], len(ids)), flat_people(knows, n["cast"])


def season(w, n, start, ways, shift=0.0, minds=None, **more):
    state, held, people = start
    first = state["day"]
    return live(w, n, state, minds or held, ways, first + n["days"] + AFTER, people, shift, new_until=first + n["days"], **more)


def as_before(w, n, start, ways, shift=0.0):
    """Round 141 in this program."""
    count = 3
    n = {**n, "given": True, "cast": "three"}
    knows = start[2]
    people = {"middle": np.tile(knows["middle"], (3, 2, 1)), "wide": np.tile(np.diag(knows["width"]), (3, 2, 1, 1))}
    return live(w, n, born(len(w["steps"]), count, w), start[:2], ways, n["days"] + AFTER, people, shift, new_until=n["days"])


# What must hold whatever anybody learns.

def unwitnessed(out, start, cast):
    """Everybody's idea of the others, worked out again from the answers they themselves were given. In how many lives does it differ?"""
    b, s = start[1][0].copy(), start[1][1].copy()
    for a, i, k in ((out["answers"][:, 1], *pair) for pair in pairs_of(cast)):
        mine = (out["answers"][:, 2] == i) & (out["answers"][:, 3] == k) & (out["answers"][:, 5] < 2)
        for day in np.unique(out["answers"][mine, 0]):
            now = mine & (out["answers"][:, 0] == day)
            r = a[now]
            b[r, i, k], s[r, i, k] = takes(b[r, i, k], s[r, i, k], X[out["answers"][now, 4]], out["answers"][now, 5].astype(float))
    return ((b != out["minds"][0]).any((1, 2, 3)) | (s != out["minds"][1]).any((1, 2, 3, 4))).sum()


def hours_twice(w, out, cast):
    """Did anybody give more hours in a day than they had?"""
    gave = np.zeros(w["free"].shape, int)
    a = out["answers"][out["answers"][:, 5] == 1]
    np.add.at(gave, (a[:, 1], ties(cast)[0][a[:, 2], a[:, 3]], a[:, 0]), 1)
    return (gave > w["free"]).any((1, 2)).sum()


def notes(k, left, due, stuck, b, s):
    m, count = k.shape[:2]
    return np.concatenate([x.reshape(m, count, -1).astype(float) for x in (k, left, due, stuck, b, s)], axis=2)


def too_early(one, two, first, cast, whose):
    """Two runs that differ only in something of `whose`. Did anybody else change before something reached them that could have changed it?"""
    m, count = one["seen"][0].shape[:2]
    reach = ties(cast)[0]
    asked = []
    for out in (one, two):
        what = np.full((len(out["seen"]), m, count, 3), -1)              # whom, about what, and the answer
        a = out["answers"]
        what[a[:, 0] - first, a[:, 1], a[:, 2]] = np.stack([reach[a[:, 2], a[:, 3]], a[:, 4], a[:, 5]], axis=1)
        asked.append(what)
    reached, bad = np.zeros((m, count), bool), np.zeros((m, count), bool)
    reached[:, whose] = True
    for day, (x, y) in enumerate(zip(one["seen"], two["seen"], strict=True)):
        p, q = asked[0][day], asked[1][day]
        other_question = (p[..., :2] != q[..., :2]).any(2)
        bad |= other_question & ~reached
        differs = (p != q).any(2)
        for v in (p, q):
            r, i = np.nonzero(differs & (v[..., 0] >= 0))
            reached[r, v[r, i, 0]] = True
        reached |= differs & ~other_question
        bad |= (x != y).any(2) & ~reached
    return bad.any(1).sum()


def saved(state, minds):
    """All there is to know between two days, as text."""
    return json.dumps([{k: v.tolist() if isinstance(v, np.ndarray) else v for k, v in state.items()}, [a.tolist() for a in minds]])


def opened(text):
    state, minds = json.loads(text)
    return {k: v if k == "day" else np.array(v) for k, v in state.items()}, tuple(np.array(a) for a in minds)


# Two Maries, the same but for the Johnny they lived with. Then one and the same morning for both.

def two_maries(ids, n, group):
    m, cast, knows, seen = len(ids), n["cast"], learned(group, n), []
    reach, place, close = ties(cast)
    to_johnny, to_ilya = place[1, 0], place[1, 2]
    for side in (1.0, -1.0):
        w = worlds(ids, n)
        w["is"][:, 0, :-1, 0], w["is"][:, 0, -1, 0] = side, 0.0        # readier or less ready to help than most; from now on like most
        state, memories, everything = past(w, n, knows)
        # she never met him in one kind of situation: those answers are taken out of what she remembers
        memories[1, to_johnny] = []
        for a in everything:
            memories[1, to_johnny].append(remembers(*gathered(a[a[:, 4] != ODD], m, 1, to_johnny), knows[1, to_johnny]))
        held = minds_from(memories, knows, cast, m)
        clean = born(m, len(reach), w)                                 # nothing under way, no favour and no refusal between any two
        clean |= {"day": state["day"], "begins": clean["begins"] + state["day"]}
        trait = w["is"][:, 1, -1] * n["differ"]

        def her(minds, trait=trait):
            johnny, ilya, never_met = (willing(minds[0][:, 1, k], minds[1][:, 1, k], x)[0]
                                       for k, x in ((to_johnny, TYPICAL), (to_ilya, TYPICAL), (to_johnny, X[ODD])))
            # Would she help, with the same request, of the same use, on an average day? What she thinks of him enters only as what she
            # expects in return. Without that term the two Maries answer alike, by construction.
            lean = n["ready"] + trait[:, 0] - n["price"] * (1 + trait[:, 2]) * n["hour_now"]
            back, use = n["back"] * (1 + trait[:, 3]), n["need"] * (1 + trait[:, 1]) * 1.5
            return {"johnny": johnny, "ilya": ilya, "never_met": never_met,
                    "yes_johnny": odds(lean + use * close[1, 0] + back * (2 * johnny - 1)),
                    "yes_ilya": odds(lean + use * close[1, 2] + back * (2 * ilya - 1))}

        out = season(w, n, (clean, held, flat_people(knows, cast)), ["learning"] * len(reach))
        a = out["answers"]
        early = a[(a[:, 2] == 1) & (a[:, 0] < state["day"] + 30)]
        me = {key: 100 * v.mean() for key, v in her(held).items()} | {f"later_{key}": 100 * v.mean() for key, v in her(out["minds"]).items()}
        seen.append(me | {f"asks_{who}": (early[:, 3] == k).sum() / m for who, k in (("johnny", to_johnny), ("ilya", to_ilya))})
    good, poor = seen
    found = {f"{key}_{tag}": v[key] for tag, v in (("good", good), ("poor", poor)) for key in v}
    found |= {f"{key}_apart": good[key] - poor[key] for key in good}
    return found | {"half_kept": found["later_johnny_apart"] - 0.5 * found["johnny_apart"], "ilya_off": abs(found["ilya_apart"])}


# Scored lives.

def settings(params):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    return n


def best_shift(n, ids, group=10 ** 6):
    """The fixed rule that did best for each in lives that are never scored, among others who learn."""
    w, *start = ready(ids, n, group)
    count, out = CASTS[n["cast"]][0], []
    for i in range(min(count, 6)):
        ways = ["rule" if j == i else "learning" for j in range(count)]
        out.append(SHIFTS[int(np.argmax([season(w, n, start, ways, z)["t"]["worth"][:, i].mean() for z in SHIFTS]))])
    return out


def train(params, seeds, state):
    """Nobody is trained here: this finds the rule to beat, in practice lives. `seeds` are those lives."""
    n = settings(params)
    return {"shift": {f"{cast}_{world}": best_shift({**n, "cast": cast, "world": world}, list(seeds)) for cast, world in params["where"]}}


def dialled(params, seed):
    """How an assumed number matters is looked at in fewer lives, and only in what the season teaches."""
    n, out = settings(params) | {"teachers": 30}, {}
    cast, world = params["where"][0]
    n |= {"cast": cast, "world": world}
    w, *start = ready([seed * 1000 + j for j in range(60)], n, seed)
    everybody = ["learning"] * CASTS[cast][0]
    all_learn = season(w, n, start, everybody)["t"]["worth"]
    for i in range(6):
        ways = ["frozen" if j == i else way for j, way in enumerate(everybody)]
        out[f"{cast}_{world}_{LEADS[i]}_season_teaches"] = float((all_learn - season(w, n, start, ways)["t"]["worth"])[:, i].mean())
    return out


def run(params, seed):
    if params.get("dial"):
        return dialled(params, seed)
    n, shift, out = settings(params), params["state"]["shift"], {}
    ids = [seed * 1000 + j for j in range(BLOCK)]
    for cast, world in params["where"]:
        found = lives(ids, {**n, "cast": cast, "world": world}, seed, shift[f"{cast}_{world}"])
        out |= {f"{cast}_{world}_{key}": float(v) for key, v in found.items()}
    for cast in params["maries"]:
        out |= {f"{cast}_maries_{key}": float(v) for key, v in two_maries(ids, {**n, "cast": cast, "world": "mild"}, seed).items()}
    return out | {key: sum(out[f"{cast}_{world}_{key}"] for cast, world in params["where"])
                  for key in ("too_early", "unwitnessed", "hours_twice", "not_the_same")}


def lives(ids, n, group, shift):
    w, *start = ready(ids, n, group)
    cast, count, first = n["cast"], CASTS[n["cast"]][0], start[0]["day"]
    everybody = ["learning"] * count
    all_learn = season(w, n, start, everybody, changed=notes)
    out = {"unwitnessed": unwitnessed(all_learn, start, cast), "hours_twice": hours_twice(w, all_learn, cast)}
    half = live(w, n, start[0], start[1], everybody, first + n["days"] // 2, start[2], new_until=first + n["days"])
    state, minds = opened(saved(half["state"], half["minds"]))
    rest = live(w, n, state, minds, everybody, first + n["days"] + AFTER, start[2], new_until=first + n["days"])
    out["not_the_same"] = (all_learn["minds"][0] != rest["minds"][0]).any() + (all_learn["ended"] != half["ended"] + rest["ended"]).any()
    fewer = {**w, "free": w["free"].copy()}
    fewer["free"][:, 0, first + 10] = 0
    out["too_early"] = too_early(all_learn, season(fewer, n, start, everybody, changed=notes), first, cast, 0)
    t = all_learn["t"]
    out["most_burdened"] = (t["gave"].max(1) / np.maximum(t["gave"].sum(1), 1)).mean()
    for i in range(min(count, 6)):                                      # outsiders are nobody's focus
        def but(way, minds=None, i=i):
            return season(w, n, start, [way if j == i else "learning" for j in range(count)], shift[i], minds)["t"]["worth"][:, i].mean()

        mine = t["worth"][:, i].mean()
        rolled = tuple(np.concatenate([a[:, :i], np.roll(a[:, i:i + 1], 1, axis=0), a[:, i + 1:]], axis=1) for a in start[1])
        rule, frozen, knowing = but("rule"), but("frozen"), but_knowing(w, n, start, i, count)
        me = {"worth": mine, "beats_rule": mine - rule, "season_teaches": mine - frozen, "room": knowing - rule,
              "beats_other_past": mine - but("learning", rolled), "season_beyond_a_fifth": mine - frozen - 0.2 * (knowing - frozen),
              "past_worth": frozen - rule, "room_left": knowing - frozen}
        me |= {key: t[key][:, i].mean() for key in ("done", "late", "dropped", "alone", "asked", "refused", "busy", "gave")}
        me["would_choose_otherwise"] = 100 * t["otherwise"][:, i].sum() / max(t["stops"][:, i].sum(), 1)
        out |= {f"{LEADS[i]}_{key}": v for key, v in me.items()}
    out["all_season_teaches"] = np.mean([out[f"{who}_season_teaches"] for who in LEADS])
    return out


def but_knowing(w, n, start, i, count):
    return season(w, n, start, ["knowing" if j == i else "learning" for j in range(count)])["t"]["worth"][:, i].mean()
