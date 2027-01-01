"""Johnny knows somebody well, and they do something that they never did. An odd day, or have they changed?

In round 110 nothing in him allowed for change. Here he lives through it. He meets the same person again and again after
the same sign, expects something, and sees what they do. One surprise proves nothing: they act by chance anyway, some
days are odd, and now and then a sign comes to mean the opposite to them. The design is GPT's of December 28, 2026.

Before that he knew other people, some of whom changed. From them he learns how each way below works best. All get the
same past and the same number of settings to choose from.

    never     round 110: he sticks to what he once knew
    calendar  he trusts it less the longer ago it was, whatever happens
    fades     he counts what was lately more, always at the same rate
    resets    after so many surprises in a row he starts afresh
    weighs    three forecasts (all he saw, what was lately, what he would expect of anybody), trusted by how well each did
    notices   how likely it is that they have changed, after each thing they do, by the rules of chance

    same       nothing changes
    odd_day    once they do what they would do on the other reading
    changed    from then on they read it the opposite way
    drifts     the same, but little by little
    returns    they change, and later change back

Each of these is run from both sides: they first read the sign as he does, or the opposite way. Two people stand for any
two. Outside canon, and every number is assumed.
"""

import math
import random
from itertools import product

WAYS = ("never", "calendar", "fades", "resets", "weighs", "notices")
COURSES = ("same", "odd_day", "changed", "drifts", "returns")
OURS = {
    "people": 40,                # how many he knew before
    "least": 0.3, "most": 1.0,   # what it is worth to somebody that it gets done
    "heeds": 0.5,                # the least that somebody lets their belief about him count; the most is wholly
    "right": 0.9,                # what the two readings of a sign say about whether he knows
    "alike": 0.8,                # how often a sign means the same to both
    "known": 30,                 # how often he had seen what they do after this sign
    "learned": 60,               # how often he has seen what they do on each reading, after other signs
    "changes": 0.02,             # how often, from one time to the next, a sign comes to mean the opposite, among those he knew
    "odd": 0.05,                 # how often somebody has an odd day
}
LONG = 40    # how many more times he meets it, in his life and in the test
WHEN = 5     # the change comes after so many of them
MIX = {"same": 0.4, "odd_day": 0.2, "changed": 0.2, "drifts": 0.1, "returns": 0.1}   # how often each happens, a guess
BACK = 25    # and in "returns" it is undone after so many


def train(params, seeds, state):
    """Each Johnny learns within his own life."""
    return state


def count(draw, chance, times):
    return sum(draw.random() < chance for _ in range(times))


def somebody(draw, n):
    """What they do on each reading of the sign: his, and the opposite. And what he knows of that."""
    worth = n["least"] + (n["most"] - n["least"]) * draw.random()
    heeds = n["heeds"] + (1 - n["heeds"]) * draw.random()
    tells = n["right"] if draw.random() < 0.5 else 1 - n["right"]
    acts = [worth * (1 - heeds * b) for b in (tells, 1 - tells)]
    knows = [(count(draw, q, n["learned"]) + 1) / (n["learned"] + 2) for q in acts]
    return acts, knows


def meets(draw, chances):
    return [draw.random() < c for c in chances]


def forecasts(way, setting, knows, before, then, alike):
    """What he expects each time, before he sees it. `before`: how often they had stepped in, out of how often."""
    did, times = before
    anybody = alike * knows[0] + (1 - alike) * knows[1]
    out = []
    if way in ("never", "calendar", "notices"):
        changes, odd = {"never": (0.0, 0.0), "calendar": (setting, 0.0), "notices": setting}[way]
        by = [(1 - odd) * knows[i] + odd * knows[1 - i] for i in range(2)]
        logs = [math.log(share) + did * math.log(q) + (times - did) * math.log(1 - q)
                for share, q in zip((alike, 1 - alike), by, strict=True)]
        first = 1 / (1 + math.exp(max(-700.0, min(700.0, logs[1] - logs[0]))))
        for came in then:
            first = first * (1 - changes) + (1 - first) * changes
            out.append(first * by[0] + (1 - first) * by[1])
            if way == "notices":
                one, other = (first * (by[0] if came else 1 - by[0]), (1 - first) * (by[1] if came else 1 - by[1]))
                first = one / (one + other)
        return out
    if way == "fades":
        # What he would expect of anybody stands for four times.
        yes, all_ = 4 * anybody, 4.0
        for came in [i < did for i in spread(did, times)] + list(then):
            out.append(yes / all_)
            yes, all_ = yes * setting + came + (1 - setting) * 4 * anybody, all_ * setting + 1 + (1 - setting) * 4
        return out[times:]
    if way == "resets":
        yes, all_, row = did + 4 * anybody, times + 4.0, 0
        for came in then:
            now = yes / all_
            out.append(now)
            row = row + 1 if (came and now < 0.5) or (not came and now >= 0.5) else 0
            yes, all_ = yes + came, all_ + 1
            if row >= setting:
                yes, all_, row = 4 * anybody, 4.0, 0
        return out
    trust, forgets = setting
    whole = [did + 4 * anybody, times + 4.0]
    lately = [4 * whole[0] / whole[1], 4.0]
    losses = [0.0, 0.0, 0.0]
    for came in then:
        three = (whole[0] / whole[1], lately[0] / lately[1], anybody)
        weights = [math.exp(-trust * (loss - min(losses))) for loss in losses]
        out.append(sum(w * f for w, f in zip(weights, three, strict=True)) / sum(weights))
        losses = [forgets * loss + (f - came) ** 2 for loss, f in zip(losses, three, strict=True)]
        whole = [whole[0] + came, whole[1] + 1]
        lately = [lately[0] * 0.8 + came, lately[1] * 0.8 + 1]
    return out


def spread(did, times):
    """The old times in an order in which what they did is spread evenly: numbers below `did` are the ones they did."""
    yes = {round((i + 0.5) * times / did - 0.5) for i in range(did)} if did else set()
    rest = iter(range(did, times))
    ones = iter(range(did))
    return [next(ones) if i in yes else next(rest) for i in range(times)]


SETTINGS = {
    "never": (0.0,),
    "calendar": (0.0, 0.001, 0.003, 0.01, 0.02, 0.03, 0.05, 0.1, 0.2),
    "fades": (0.6, 0.7, 0.8, 0.85, 0.9, 0.94, 0.97, 0.985, 1.0),
    "resets": (1, 2, 3, 4, 5, 6, 8, 10, 99),
    "weighs": tuple(product((1.0, 3.0, 9.0), (0.7, 0.9, 1.0))),
    "notices": tuple(product((0.0, 0.01, 0.04), (0.0, 0.05, 0.15))),
}


def life(draw, n):
    """The setting of each way that would have foretold best what the people he knew did."""
    past = []
    for _ in range(n["people"]):
        acts, knows = somebody(draw, n)
        now = int(draw.random() >= n["alike"])
        before = (count(draw, acts[now], n["known"]), n["known"])
        chances = []
        for _ in range(LONG):
            if draw.random() < n["changes"]:
                now = 1 - now
            chances.append(acts[1 - now] if draw.random() < n["odd"] else acts[now])
        past.append((knows, before, meets(draw, chances)))

    def misses(way, setting):
        return sum((f - came) ** 2 for knows, before, then in past
                   for f, came in zip(forecasts(way, setting, knows, before, then, n["alike"]), then, strict=True))
    return {way: min(SETTINGS[way], key=lambda s, way=way: misses(way, s)) for way in WAYS}


def course(name, start, acts):
    """How likely they are to step in, each time."""
    old, new = acts[start], acts[1 - start]
    if name == "same":
        return [old] * LONG
    if name == "odd_day":
        return [new if t == WHEN else old for t in range(LONG)]
    if name == "changed":
        return [old if t < WHEN else new for t in range(LONG)]
    if name == "drifts":
        return [old + (new - old) * min(1.0, max(0.0, (t - WHEN + 1) / 20)) for t in range(LONG)]
    return [new if WHEN <= t < BACK else old for t in range(LONG)]


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    settings = life(random.Random(f"people-change/life/{seed}"), n)
    who = random.Random(f"people-change/person/{seed}")
    acts, knows = somebody(who, n)
    worth = n["least"] + (n["most"] - n["least"]) * who.random()
    out = {"thinks_they_change": 100.0 * settings["notices"][0], "allows_for_change": 100.0 * (settings["notices"][0] > 0)}
    out |= {f"takes_{way}": 0.0 for way in WAYS}
    for name in COURSES:
        for way in WAYS:
            out[f"miss_{name}_{way}"] = out[f"open_{name}_{way}"] = 0.0
            out[f"first_{name}_{way}"] = out[f"late_{name}_{way}"] = 0.0
        for start in (0, 1):
            chances = course(name, start, acts)
            # The same chance decides in every course, so the first surprise is the same.
            luck = random.Random(f"people-change/luck/{seed}/{start}")
            before = (count(luck, acts[start], n["known"]), n["known"])
            then = meets(luck, chances)
            for way in WAYS:
                f = forecasts(way, settings[way], knows, before, then, n["alike"])
                off = [100 * (a - b) ** 2 for a, b in zip(f, chances, strict=True)]
                out[f"miss_{name}_{way}"] += sum(off[WHEN:]) / (LONG - WHEN) / 2
                out[f"first_{name}_{way}"] += off[WHEN] / 2
                out[f"late_{name}_{way}"] += sum(off[WHEN + 15:WHEN + 20]) / 10
                if name == "changed":   # how often they meet until he expects the new rather than the old
                    middle = sum(acts) / 2
                    out[f"takes_{way}"] += next((i for i, x in enumerate(f[WHEN:]) if (x > middle) == (acts[1 - start] > middle)),
                                                LONG - WHEN) / 2
                out[f"open_{name}_{way}"] += sum(100 * (1 - worth * (1 - a)) * (1 - b) for a, b in
                                                 zip(f[WHEN:], chances[WHEN:], strict=True)) / (LONG - WHEN) / 2
    for way in WAYS:
        out[f"miss_mix_{way}"] = sum(share * out[f"miss_{name}_{way}"] for name, share in MIX.items())
    for way in ("weighs", "notices"):
        out[f"beats_fading_{way}"] = out["miss_mix_fades"] - out[f"miss_mix_{way}"]
    for name in COURSES:
        out[f"helps_{name}"] = out[f"miss_{name}_never"] - out[f"miss_{name}_fades"]
        out[f"mended_{name}"] = out[f"open_{name}_never"] - out[f"open_{name}_fades"]
    return out
