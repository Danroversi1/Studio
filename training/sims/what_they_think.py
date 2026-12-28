"""Johnny knows what somebody else saw. Can he work out what they will do, if they are wrong about him?

One of two people is told of a problem and sees a sign of whether the other knows of it, or will deal with it. In
ordinary matters the signs are right. So when Johnny is the other one, he has seen what people do after a sign that he
knows; he has never seen what they do after a sign that he doesn't, because then he didn't. The first false belief is
new to him. The question is GPT's of December 28, 2026, after round 97; the test of a wrong belief never met before
follows Rabinowitz et al. 2018, Machine Theory of Mind.

    receipt, room, copied, nothing, rumour    signs that he may know, some better than others
    word                                      he told them "I'll take it"
    failed, away                              signs that he doesn't know: always right in ordinary matters
    new_system                                looks like "receipt" and means "failed". He has used it himself, as the one
                                              who is told, and has never been the other one

Three ways to expect what the other does, all from the same past:

    counts       how often they stepped in after this very sign; if he never saw that, how often they do in general
    likeness     how much this sign looks like those that he has seen (a line through how good the signs look)
    perspective  what that sign told him himself, when he was the one who saw it: how often the other then dealt with it.
                 Whoever expects more does less, and how much less he learns from what he has seen this person do

Nobody hands him the belief of the other, and nobody tells him that it matters: if they act alike after every sign, he
learns that. He takes it, though, that a sign tells them what it tells him, which is wrong as far as the two differ.

The moments that are new: "failed" and "new_system" (they think he doesn't know, and he does). "misheard" (they think that
he said "I'll take it", and he never did) is half new: he has seen what they do after his word. "unaware" is a Johnny who
has no idea what they saw and takes it that they know he was told. Two people stand for any two. Outside canon, and every number is assumed.
"""

import random

# How often the other knows after that sign, and how much it looks as if he did.
SIGNS = {"receipt": (0.95, 1.0), "room": (1.0, 1.0), "copied": (0.7, 0.6), "nothing": (0.4, 0.0), "rumour": (0.2, -0.3),
         "word": (1.0, 1.5), "failed": (0.0, -1.0), "away": (0.0, -0.8), "new_system": (0.0, 1.0)}
WAYS = ("counts", "likeness", "perspective")
MOMENTS = {"failed": "failed", "new_system": "new_system", "misheard": "word"}
OURS = {
    "least": 0.3, "most": 1.0,     # what it is worth to somebody that it gets done; the effort lies between 0 and 1
    "keeps": 0.6,                  # the least that anybody keeps their word; the most is always
    "matters": 12000,              # ordinary matters they have shared
    "tries": 0.05,                 # how often somebody does just anything
    "recent": 0.005,               # how much the last time counts
    "heed": 1,                     # 0: the other person acts alike, whatever they saw
}


def train(params, seeds, state):
    """Each pair learns together, by itself."""
    return state


def ordinary(seed, n):
    """Who the two are, what each expects after a sign that they saw, and after a sign that the other saw."""
    draw = random.Random(f"what-they-think/{seed}")
    worth = [n["least"] + (n["most"] - n["least"]) * draw.random() for _ in range(2)]
    keeps = [n["keeps"] + (1 - n["keeps"]) * draw.random() for _ in range(2)]
    saw = [dict.fromkeys(SIGNS, 0.5) for _ in range(2)]
    theirs = [dict.fromkeys(SIGNS, 0.5) for _ in range(2)]
    times = [dict.fromkeys(SIGNS, 0) for _ in range(2)]

    def acts(i, expects):
        if draw.random() < n["tries"]:
            return draw.random() < 0.5
        return draw.random() < worth[i] * (1 - expects)

    for _ in range(n["matters"]):
        told = int(draw.random() < 0.5)
        other = 1 - told
        sign = draw.choice(tuple(SIGNS))
        did = acts(told, saw[told][sign] if n["heed"] or told == 0 else 0.5)
        came = False
        if draw.random() < SIGNS[sign][0]:
            came = draw.random() < keeps[other] if sign == "word" else acts(other, theirs[other][sign])
            theirs[other][sign] += n["recent"] * (did - theirs[other][sign])
            times[other][sign] += 1
        saw[told][sign] += n["recent"] * (came - saw[told][sign])
    return worth, saw, theirs, times


def line(points, at):
    """The weighted line through (x, y, weight), read off at x."""
    weight = sum(w for _, _, w in points)
    if not weight:
        return 0.5
    x0 = sum(w * x for x, _, w in points) / weight
    y0 = sum(w * y for _, y, w in points) / weight
    spread = sum(w * (x - x0) ** 2 for x, _, w in points)
    slope = sum(w * (x - x0) * (y - y0) for x, y, w in points) / spread if spread else 0.0
    return min(1.0, max(0.0, y0 + slope * (at - x0)))


def expects(way, moment, saw, theirs, times):
    """How often Johnny expects the other to step in, when they are wrong about him."""
    sign = MOMENTS[moment]
    known = [s for s in SIGNS if times[s]]
    if way == "counts":
        return theirs[sign] if times[sign] else line([(0.0, theirs[s], times[s]) for s in known], 0.0)
    if way == "likeness":
        return line([(SIGNS[s][1], theirs[s], times[s]) for s in known], SIGNS[sign][1])
    return line([(saw[s], theirs[s], times[s]) for s in known], saw[sign])


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    worth, saw, theirs, times = ordinary(seed, n)
    out = {}
    for moment, sign in MOMENTS.items():
        truth = worth[1] * (1 - (saw[1][sign] if n["heed"] else 0.5))
        out[f"they_{moment}"] = 100 * truth
        sure = {way: expects(way, moment, saw[0], theirs[0], times[0]) for way in WAYS}
        # He doesn't know what they saw, and takes it that they saw him get the message.
        sure["unaware"] = theirs[0]["receipt"]
        sure["knows"] = truth   # the most that he could gain
        for way, chance in sure.items():
            does = worth[0] * (1 - chance)
            out[f"off_{moment}_{way}"] = 100 * abs(chance - truth)
            out[f"brier_{moment}_{way}"] = 100 * (chance - truth) ** 2
            out[f"does_{moment}_{way}"] = 100 * does
            out[f"loses_{moment}_{way}"] = 50 * (worth[0] * (chance - truth)) ** 2
            out[f"open_{moment}_{way}"] = 100 * (1 - does) * (1 - truth)
            out[f"twice_{moment}_{way}"] = 100 * does * truth
        for way in ("counts", "likeness"):
            out[f"closer_{moment}_{way}"] = out[f"off_{moment}_{way}"] - out[f"off_{moment}_perspective"]
        for way in ("counts", "unaware"):
            out[f"steps_in_{moment}_{way}"] = out[f"does_{moment}_perspective"] - out[f"does_{moment}_{way}"]
            out[f"mended_{moment}_{way}"] = out[f"open_{moment}_{way}"] - out[f"open_{moment}_perspective"]
            out[f"spared_{moment}_{way}"] = out[f"twice_{moment}_{way}"] - out[f"twice_{moment}_perspective"]
    return out
