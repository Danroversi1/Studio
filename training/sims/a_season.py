"""Does a season of ordinary life make Johnny, Marie and Ilya better at what they themselves want?

Each of the three has up to three things of their own under way: so much work, so much worth, a day by which it has to be done. Many get
stuck and need a hand. Then they ask one of the other two, do it the long way alone, or let it go. Whoever comes through gives an hour of
their own day, which their own things then lack. Nobody is told what somebody else thinks, wants or has under way.

They come into the season with a life of twelve stretches with each other (sims/long_lives.py). The season is one stretch more: the others
are partly who they always were and partly what this season makes of them. Whoever learns takes every answer in. There is one Marie: whoever
asks her meets the same person, with the same hours. What the two others think of her comes from what each of them saw.

Ways of judging whether somebody will come through:
    learning   what they brought along, and every answer since
    frozen     what they brought along, and nothing after
    rule       what people are like, shifted by whatever amount did best in other lives
    knowing    the true chance (not how it will turn out)
    watching   acts as the frozen one does, sees what he sees, and takes it in: the same evidence, for judgment alone

Everybody decides by the same sums, so the ways differ in that judgment alone. The sums, how willing somebody is, and every number are
given by us. The season ends for the count and not for them: what was begun in it is followed to its end. Outside canon.
"""

import functools
import json

import numpy as np

from sims import long_lives as before
from sims.kept_lives import X, odds
from sims.long_lives import chance

THREE = ("johnny", "marie", "ilya")
OTHERS = np.array([[1, 2], [0, 2], [0, 1]])
OURS = {
    "world": "mild",
    "days": 90,
    "stuck": 0.7,        # of their things need a hand once
    "free": 0.75,        # chance of each of two free hours a day
    "alone": 3,          # hours more, without the hand
    "hour": 0.3,         # what an hour costs them
    "asking": 0.15,      # and asking
    "care": 0.3,         # of the worth of what they helped with
    "slack": 1.0,        # how much time things leave
    "gap": 4.0,          # days between two things, on average
    "stretches": 12,     # of life they bring along
}
AFTER, PLACES, MANY, TRIES = 60, 3, 60, 8
SHIFTS = (-9.0, -1.5, -1.0, -0.5, 0.0, 0.5, 1.0, 1.5, 9.0)
COUNTS = ("begun", "done", "late", "dropped", "asked", "refused", "busy", "alone", "gave", "own", "care", "hours")
BLOCK = 80               # lives in one scored history


def lives_of(n):
    return {**before.OURS, "world": n["world"], "stretches": n["stretches"]}


# The world outside them. Every draw has its place beforehand, so that one act more or less moves nobody's luck.

def one_world(i, n):
    rng = np.random.default_rng([141, i])
    days, shape = n["days"] + AFTER, (3, PLACES, MANY)
    steps = rng.integers(2, 8, shape)
    out = {
        "steps": steps,
        "worth": steps * rng.lognormal(0, 0.5, shape),
        "time": np.ceil(steps * n["slack"] * rng.uniform(1.5, 5, shape)).astype(int) + 2,
        "stuck_at": np.where(rng.random(shape) < n["stuck"], np.floor(rng.random(shape) * steps).astype(int), -1),
        "at": rng.integers(0, 32, shape),
        "gap": 1 + rng.poisson(n["gap"], shape),
        "free": (rng.random((3, days, 2)) < n["free"]).sum(2),
        "first": rng.random((3, days)),
        "luck": rng.random((*shape, 2, TRIES)),
    }
    made = lives_of(n)
    r, who = before.people(rng, 3, made, n["world"])
    seen = who[OTHERS.reshape(-1)]                       # who knows whom: two for each of the three, from occasions of their own
    at, did = before.lived(rng, seen, made["occasions"])
    return out | {"r": r, "who": who, "lived_at": at[:, :-1], "lived_did": did[:, :-1]}


def worlds(ids, n):
    each = [one_world(i, n) for i in ids]
    out = {k: np.stack([w[k] for w in each]) for k in each[0]}
    out["bears"] = out["who"][:, :, -1][:, OTHERS]      # what each of the others is like this season
    return out


def brought(w, n, group):
    """What everybody holds of the two others when the season begins: the likeliest weights, and how unsure they are."""
    made = lives_of(n)
    knows = learned(group, n["world"], made)
    at, did = (w[k].reshape(-1, made["stretches"], made["occasions"]) for k in ("lived_at", "lived_did"))
    memories = np.stack([before.remembers(at[:, j], did[:, j], knows) for j in range(made["stretches"])], axis=1)
    b, s = opens(memories, knows)
    return b.reshape(-1, 3, 2, 6), s.reshape(-1, 3, 2, 6, 6), knows


def learned(group, world, made):
    """What this group's people taught them of people. A group for every scored history, so that no two share one."""
    return before._learns(group, world, tuple(sorted((k, v) for k, v in made.items() if k != "world")))


def opens(memories, knows):
    """Saved memories of twelve stretches, as rounds 139 and 140 keep them, become what somebody expects of the next one."""
    m = len(memories)
    mind = before.begins(m, knows)
    for j in range(memories.shape[1]):
        mind = before.takes_in(mind, memories[:, j], knows)
    each = before.weighted(np.tile(knows["consistent"], (m, 1)), before.fits(mind, knows))
    r, unsure = before.TRIES[None, :, None], np.linalg.inv(mind["a"])
    middle = knows["middle"] + r * np.einsum("nrfg,nrg->nrf", unsure, mind["h"])
    spread = r[..., None] ** 2 * unsure + (1 - r[..., None] ** 2) * np.diag(knows["width"])
    b = np.einsum("nr,nrf->nf", each, middle)
    away = middle - b[:, None]
    return b, np.einsum("nr,nrfg->nfg", each, spread + away[..., None] * away[..., None, :])


def willing(b, s, x):
    """b (..., 6), s (..., 6, 6), x (..., 6): the chance, allowing for how unsure one is."""
    v = np.einsum("...f,...fg,...g->...", x, s, x)
    return odds((x * b).sum(-1) / np.sqrt(1 + np.pi * v / 8)), v


def takes(b, s, x, yes):
    """One answer changes what somebody holds of somebody: more where they were unsure."""
    sx = np.einsum("nfg,ng->nf", s, x)
    guess, v = willing(b, s, x)
    sure = guess * (1 - guess)
    return b + sx * ((yes - guess) / (1 + sure * v))[:, None], s - sx[..., None] * sx[..., None, :] * (sure / (1 + sure * v))[:, None, None]


def pays(value, hours, time, n):
    """What something is worth going on with, with so many hours to do in so many days."""
    return value * odds((0.6 * time - hours) / 1.5) - n["hour"] * hours


def season(w, n, start, ways, shift=0.0, found=False, missing=None, trace=False, since=None, until=None, meddle=None):
    """`ways`: how each of the three judges. Returns what became of their things, what everybody holds in the end, and with `trace` every day.

    `found`: Johnny finds something on his first day. `missing`: this one has no free hour on the tenth day, and nothing else is different.
    `until`: stop before this day and return all there is to know, as text; `since`: go on from such a text. `meddle`: a fault, for tests.
    """
    m, days = len(w["steps"]), n["days"] + AFTER
    b, s, knows = start[0].copy(), start[1].copy(), start[2]
    usual, wide = knows["middle"], np.diag(knows["width"])
    learns = np.array([x in ("learning", "watching") for x in ways])
    keeps = [x == "watching" for x in ways]
    rows, who, place = np.ogrid[:m, :3, :PLACES]
    steps, worth = w["steps"].copy(), w["worth"].copy()
    if found:                                  # something large that needs a hand, on Johnny's first day
        steps[:, 0, 0, 0], worth[:, 0, 0, 0] = 7, 30.0
    if since is None:
        whole = [np.zeros((m, 3, PLACES), int) for _ in range(6)]
        begins = w["gap"][:, :, :, 0] - 1
        under = np.zeros((m, 3, PLACES), bool)
        t = {key: np.zeros((m, 3)) for key in COUNTS}
        ended, first_day = np.zeros((m, 3, PLACES, MANY), int), 0
    else:
        first_day, whole, begins, under, t, ended, b, s = wakes(since)
    k, left, due, tries, stuck, came = whole
    log = []

    def ends(which, how, day):
        ended[np.nonzero(which)[0], np.nonzero(which)[1], np.nonzero(which)[2], k[which]] = how
        under[which] = False
        k[which] += 1
        begins[which] = day + w["gap"][rows, who, place, np.minimum(k, MANY - 1)][which]

    for day in range(first_day, days):
        if day == until:
            return sleeps(day, [k, left, due, tries, stuck, came], begins, under, t, ended, b, s)
        new = ~under & (begins <= day) & (day < n["days"]) & (k < MANY)
        now = (rows, who, place, np.minimum(k, MANY - 1))
        left[new], due[new] = steps[now][new], day + w["time"][now][new]
        stuck[new], tries[new], came[new] = 0, 0, 0
        under |= new
        t["begun"] += new.sum(2)
        if trace:
            log.append([np.concatenate([a.reshape(m, 3, -1).astype(float) for a in (k, under, left, due, stuck, tries, b, s)], axis=2)])
        value, at = worth[now], w["at"][now]
        rest = due - day
        stuck = np.where(under & (stuck == 0) & (w["stuck_at"][now] >= 0) & (steps[now] - left >= w["stuck_at"][now]), 1, stuck)

        by_self, go_on = pays(value, left + n["alone"], rest, n), pays(value, left, rest, n)
        x = X[at][..., None, :]
        true = np.stack([chance(w["bears"][:, :, j], at) for j in (0, 1)], axis=-1)
        held, _ = willing(b[:, :, None], s[:, :, None], x)
        if any(keeps):
            held = np.where(np.array(keeps)[None, :, None, None], willing(start[0][:, :, None], start[1][:, :, None], x)[0], held)
        flat, _ = willing(usual, wide, x)
        flat = odds(before.logit(flat) + shift)
        p = np.stack([true[:, i] if ways[i] == "knowing" else np.broadcast_to(flat[:, i], true[:, i].shape) if ways[i] == "rule" else held[:, i]
                      for i in range(3)], axis=1)
        p = np.where(tries[..., None] < TRIES, p, 0)
        which = p.argmax(-1)
        best = p.max(-1)
        ask = best * go_on + (1 - best) * np.maximum(pays(value, left + n["alone"], rest - 1, n), 0) - n["asking"]
        held_up = under & (stuck == 1)
        go = held_up & (ask > np.maximum(by_self, 0))
        self_ = held_up & ~go & (by_self > 0)
        drop = (held_up & ~go & ~self_) | (under & (stuck != 1) & (go_on <= 0))
        left = left + n["alone"] * self_
        stuck = np.where(self_, 2, stuck)
        t["alone"] += self_.sum(2)
        t["dropped"] += drop.sum(2)
        ends(drop, 3, day)
        # one question a day, the one that matters most
        lead = np.where(go, ask - np.maximum(by_self, 0), -1.0)
        one = lead.argmax(2)
        asks = lead.max(2) > 0
        hours = w["free"][:, :, day].copy()
        if missing is not None and day == 10:
            hours[:, missing] = 0
        turn = np.argsort(w["first"][:, :, day], axis=1)
        said = np.zeros((m, 3), int)                       # to whom each spoke, 1 to 3
        got = np.zeros((m, 3), int)                        # 1 yes, 2 no, 3 not today
        about = np.zeros((m, 3), int)                      # in which circumstances each asked
        heard = np.zeros((m, 3, 3), int)                   # which request reached each, by whom
        for j in range(3):
            i = turn[:, j]
            row = np.nonzero(asks[np.arange(m), i])[0]
            i = i[row]
            pl = one[row, i]
            t2 = which[row, i, pl]
            whom = OTHERS[i, t2]
            c = at[row, i, pl]
            free = hours[row, whom] > 0
            yes = w["luck"][row, i, pl, np.minimum(k[row, i, pl], MANY - 1), t2, tries[row, i, pl]] < true[row, i, pl, t2]
            said[row, i], heard[row, whom, i] = whom + 1, 1 + tries[row, i, pl] + TRIES * (pl + PLACES * k[row, i, pl])
            got[row, i] = np.where(~free, 3, np.where(yes, 1, 2))
            helped = free & yes
            hours[row[helped], whom[helped]] -= 1
            t["gave"][row[helped], whom[helped]] += 1
            stuck[row[helped], i[helped], pl[helped]] = 2
            came[row[helped], i[helped], pl[helped]] = whom[helped] + 1
            tries[row[free], i[free], pl[free]] += 1
            t["asked"][row, i] += 1
            t["refused"][row, i] += free & ~yes
            t["busy"][row, i] += ~free
            take = free & learns[i]
            rr, ii, tt, y = row[take], i[take], t2[take], yes[take].astype(float)
            if len(rr):
                b[rr, ii, tt], s[rr, ii, tt] = takes(b[rr, ii, tt], s[rr, ii, tt], X[c[take]], y)
            about[row, i] = c + 1
        if meddle:
            meddle(day, b, s)
        spent = w["free"][:, :, day] - hours if missing is None else None
        # the rest of the day goes to their own things
        for _ in range(2):
            can = under & (stuck != 1) & (left > 0)
            urge = np.where(can, value / np.maximum(left, 1) * odds((0.6 * (due - day) - left) / 1.5), -1.0)
            pick = urge.argmax(2)
            works = (hours > 0) & (urge.max(2) > 0)
            left[np.nonzero(works)[0], np.nonzero(works)[1], pick[works]] -= 1
            hours -= works
            t["hours"] += works
            can_stick = under & (stuck == 0) & (w["stuck_at"][now] >= 0) & (steps[now] - left >= w["stuck_at"][now]) & (left > 0)
            stuck = np.where(can_stick, 1, stuck)
        done = under & (left <= 0)
        t["done"] += done.sum(2)
        t["own"] += (value * done).sum(2)
        for j in range(3):
            t["care"][:, j] += n["care"] * (value * (done & (came == j + 1))).sum((1, 2))
        ends(done, 1, day)
        late = under & (day >= due)
        t["late"] += late.sum(2)
        ends(late, 2, day)
        if trace:
            log[-1].append(np.concatenate([heard, np.stack([got, said, about], 2)], axis=2))
            log[-1].append((spent, hours, b.copy(), s.copy()))
    t["worth"] = t["own"] + t["care"] - n["hour"] * (t["hours"] + t["gave"]) - n["asking"] * t["asked"]
    return t, ended, (b, s), log


@functools.lru_cache(maxsize=64)
def _best_shift(world, made, ids):
    n = dict(made)
    w = worlds(ids, n)
    start = brought(w, n, 1_000_000)
    out = []
    for i in range(3):
        ways = ["learning"] * 3
        ways[i] = "rule"
        out.append(SHIFTS[int(np.argmax([season(w, n, start, ways, z)[0]["worth"][:, i].mean() for z in SHIFTS]))])
    return tuple(out)


def best_shift(n, ids):
    """The rule that did best for each of the three in lives that are never scored, among others who learn."""
    return _best_shift(n["world"], tuple(sorted(n.items())), tuple(ids))


def too_early(a, b, whom):
    """Did anything in somebody change before something reached them that could have changed it?"""
    m = len(a[0][0])
    reached, bad = np.zeros(m, bool), np.zeros(m, bool)
    for (sa, ia, _), (sb, ib, _) in zip(a, b, strict=True):
        bad |= (sa[:, whom] != sb[:, whom]).any(1) & ~reached
        # what they were asked and answered today counts from today on
        reached |= (ia[:, whom] != ib[:, whom]).any(1)
    return bad


def unwitnessed(days, start, ways):
    """Everybody's idea of the two others, worked out again from the answers they themselves were given. How many differ from what they hold?"""
    b, s = start[0].copy(), start[1].copy()
    bad = np.zeros(len(b), bool)
    for _, seen, (_, _, held_b, held_s) in days:
        for i in range(3):
            if ways[i] == "learning":
                got, whom, c = seen[:, i, 3], seen[:, i, 4] - 1, seen[:, i, 5] - 1
                row = np.nonzero((got == 1) | (got == 2))[0]
                if len(row):
                    j = (whom[row, None] == OTHERS[i]).argmax(1)
                    b[row, i, j], s[row, i, j] = takes(b[row, i, j], s[row, i, j], X[c[row]], (got[row] == 1).astype(float))
        bad |= (b != held_b).any((1, 2, 3)) | (s != held_s).any((1, 2, 3, 4))
    return bad


def hours_twice(w, days):
    """Did anybody give away or use an hour they didn't have, or the same hour twice?"""
    bad = np.zeros(len(w["steps"]), bool)
    for day, (_, seen, (spent, unused, _, _)) in enumerate(days):
        gave = np.stack([((seen[:, :, 3] == 1) & (seen[:, :, 4] == j + 1)).sum(1) for j in range(3)], axis=1)
        bad |= ((gave != spent) | (unused < 0) | (gave + unused > w["free"][:, :, day])).any(1)
    return bad


def sleeps(day, whole, begins, under, t, ended, b, s):
    return json.dumps([day, [a.tolist() for a in whole], begins.tolist(), under.tolist(), {k: v.tolist() for k, v in t.items()}, ended.tolist(),
                       b.tolist(), s.tolist()])


def wakes(text):
    day, whole, begins, under, t, ended, b, s = json.loads(text)
    return (day, [np.array(a) for a in whole], np.array(begins), np.array(under), {k: np.array(v) for k, v in t.items()}, np.array(ended),
            np.array(b), np.array(s))


def through(a, b, focal, second, third):
    """Lives in which what first reached the third came from the second and not from the focal one."""
    m = len(a[0][0])
    seen, by = np.zeros(m, bool), np.zeros(m, bool)
    for (_, ia, _), (_, ib, _) in zip(a, b, strict=True):
        other = ia[:, third] != ib[:, third]
        first = other.any(1) & ~seen
        direct = other[:, focal] | ((ia[:, third, 4] == focal + 1) & other[:, 3])
        by |= first & ~direct
        seen |= first
    return by


# Scored lives.

def train(params, seeds, state):
    """Nobody is trained here: this finds the rule to beat, in practice lives. `seeds` are those lives."""
    n = {**OURS, **params.get("ours", {})}
    return {"practice": list(seeds), "made": n, "shift": {world: list(best_shift({**n, "world": world}, seeds)) for world in ("mild", "wide")}}


def judgment(w, held):
    """How far off somebody is about the two others in all circumstances, Brier x100."""
    m = len(w["steps"])
    at = np.tile(np.arange(32), (m, 3, 2, 1))
    p, _ = willing(held[0][..., None, :], held[1][..., None, :, :], X[at])
    return 100 * ((p - chance(w["bears"], at)) ** 2).mean((2, 3))


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    state, out = params["state"], {}
    ids = [seed * 1000 + j for j in range(20 if params.get("dial") else BLOCK)]       # how the numbers matter is looked at in fewer lives
    for world in ("mild", "wide"):
        here = {**n, "world": world}
        shift = state["shift"][world] if n == state["made"] else best_shift(here, state["practice"][:60])
        w = worlds(ids, here)
        start = brought(w, here, seed)
        out |= {f"{world}_{key}": float(value) for key, value in lives(w, here, start, shift).items()}
    return out | {key: out[f"mild_{key}"] + out[f"wide_{key}"] for key in ("too_early", "unwitnessed", "hours_twice", "not_the_same")}


def lives(w, n, start, shift):
    everybody = ["learning"] * 3
    all_learn, ends_l, held, days_l = season(w, n, start, everybody, trace=True)
    nobody = season(w, n, start, ["frozen"] * 3)[0]
    out = {"unwitnessed": unwitnessed(days_l, start, everybody).sum(), "hours_twice": hours_twice(w, days_l).sum()}
    half = season(w, n, start, everybody, until=n["days"] // 2)
    again, ends_a, held_a, _ = season(w, n, start, everybody, since=half)
    out["not_the_same"] = float(any((all_learn[k] != again[k]).any() for k in again) or (ends_l != ends_a).any()
                                or any((x != y).any() for x, y in zip(held, held_a, strict=True)))
    for tag, t in (("learning", all_learn), ("frozen", nobody)):
        out |= {f"together_{tag}": t["worth"].sum(1).mean(), f"most_burdened_{tag}": (t["gave"].max(1) / np.maximum(t["gave"].sum(1), 1)).mean()}
    # Johnny finds something, and the others can't know it before it reaches them
    _, _, _, days_f = season(w, n, start, everybody, found=True, trace=True)
    out["too_early"] = too_early(days_l, days_f, 1).sum() + too_early(days_l, days_f, 2).sum()
    off = judgment(w, held)
    for i, name in enumerate(THREE):
        def but(way, start=start, i=i, **more):
            return season(w, n, start, [way if j == i else "learning" for j in range(3)], shift[i], **more)

        def mine(t, key="worth", i=i):
            return t[key][:, i].mean()

        frozen, ends_z, _, days_z = but("frozen", trace=True)
        rule, knowing = but("rule")[0], but("knowing")[0]
        alone = season(w, n, start, ["learning" if j == i else "frozen" for j in range(3)])[0]
        watched = but("watching")[2]
        roll = [np.concatenate([a[:, :i], np.roll(a[:, i:i + 1], 1, axis=0), a[:, i + 1:]], axis=1) for a in start[:2]]
        other_past = but("learning", (*roll, start[2]))[0]
        _, ends_m, _, days_m = but("learning", missing=i, trace=True)
        me = {
            "beats_rule": mine(all_learn) - mine(rule),
            "room": mine(knowing) - mine(rule),
            "season_teaches": mine(all_learn) - mine(frozen),
            "beats_other_past": mine(all_learn) - mine(other_past),
            "alone_learns": mine(alone) - mine(nobody),
            "others_learn": mine(frozen) - mine(nobody),
            "own_beats_rule": mine(all_learn, "own") - mine(rule, "own"),
            "off_brought": judgment(w, start)[:, i].mean(), "off_after": off[:, i].mean(), "off_same_evidence": judgment(w, watched)[:, i].mean(),
        }
        me["room_left"] = me["room"] - me["beats_rule"] + me["season_teaches"]
        me["season_beyond_a_fifth"] = me["season_teaches"] - 0.2 * me["room_left"]
        for key in ("done", "late", "dropped", "asked", "refused", "busy", "gave"):
            me[f"{key}_learning"], me[f"{key}_rule"], me[f"{key}_frozen"] = mine(all_learn, key), mine(rule, key), mine(frozen, key)
        for tag, ends_b, days_b in (("learning", ends_z, days_z), ("an_hour", ends_m, days_m)):
            for second in OTHERS[i]:
                third = 3 - i - second
                by = through(days_l, days_b, i, second, third)
                changed = (ends_l[:, third] != ends_b[:, third]).sum((1, 2))
                me[f"{tag}_reaches_third_by_{THREE[second]}"] = (by & (changed > 0)).mean()
            me[f"{tag}_changes_others"] = np.mean([(ends_l[:, j] != ends_b[:, j]).sum((1, 2)).mean() for j in OTHERS[i]])
        out |= {f"{name}_{key}": value for key, value in me.items()}
    return out
