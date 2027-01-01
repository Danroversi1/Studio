"""The same sign means something else to each of them. Does Johnny notice?

A green tick told Johnny, all his life, that a message had arrived. Somebody else has learned at their own work that it
only means "in the queue". Neither is wrong about their own past. In round 98 he took it that a sign tells others what it
tells him. Here that can fail. The question is GPT's of December 28, 2026.

Somebody sees a sign of whether Johnny knows of a problem. The more they think that he does, the less they do themselves.
How much less differs from person to person, and he learns it from what this person did after other signs. He never saw
what they do after this one. What he has is his own past with the sign, and a few times when he was there and saw how it
turned out for them.

    counts      what this person does in general
    pooled      how often the sign was right, whoever it was that saw it
    projection  how often it was right for him
    their_eyes  how often it was right for them, as far as he saw, leaning on his own past where he saw little
    learns      whichever of these, and of the ways to lean, best foretells what they did after the other signs

    both_no     it told both that he doesn't know
    he_no       it told him so, and it told them that he does: he thinks that they feel alone, and they don't
    he_yes      the other way round
    hidden      like he_no, and he never saw what it told them

"learns" isn't told that people differ. If they don't, his own past foretells them best, and he goes by that. Two people
stand for any two. Outside canon, and every number is assumed.
"""

import random

WAYS = ("counts", "pooled", "projection", "their_eyes", "learns")
MOMENTS = {"both_no": (0, 0), "he_no": (0, 1), "he_yes": (1, 0), "hidden": (0, 1)}
LEANS = (0.5, 2, 8, 32)
OURS = {
    "least": 0.3, "most": 1.0,   # what it is worth to somebody that it gets done; the effort lies between 0 and 1
    "heeds": 0.5,                # the least that somebody lets their belief about him count; the most is wholly
    "right": 0.9,                # how often a sign for "he knows" is right; one for "he doesn't" is wrong as seldom
    "signs": 8,                  # other signs, after which he has seen what they do
    "alike": 0.8,                # how often such a sign means the same to both
    "own": 100,                  # how often each has met a sign in their own life
    "watched": 10,               # how often he was there and saw how it turned out for them
    "acts": 30,                  # how often he has seen what they do after a sign
}


def train(params, seeds, state):
    """Each pair learns by itself."""
    return state


def line(points, at):
    """The weighted line through (x, y), read off at x."""
    x0 = sum(x for x, _ in points) / len(points)
    y0 = sum(y for _, y in points) / len(points)
    spread = sum((x - x0) ** 2 for x, _ in points)
    slope = sum((x - x0) * (y - y0) for x, y in points) / spread if spread else 0.0
    return min(1.0, max(0.0, y0 + slope * (at - x0)))


def believed(way, sign):
    """How sure he takes them to be, after that sign, that he knows."""
    own, met, theirs, seen = sign["own"], sign["met"], sign["theirs"], sign["seen"]
    mine = (own + 1) / (met + 2)
    if way == "counts":
        return 0.0
    if way == "projection":
        return mine
    if way == "pooled":
        return (own + theirs + 1) / (met + seen + 2)
    return (way * mine + theirs) / (way + seen)


def foretells(way, signs, at):
    return line([(believed(way, s), s["did"]) for s in signs], believed(way, at))


def best(signs):
    """The way that would have foretold each familiar sign best from the others."""
    def misses(way):
        return sum((foretells(way, signs[:i] + signs[i + 1:], s) - s["did"]) ** 2 for i, s in enumerate(signs))
    return min(("counts", "projection", "pooled", *LEANS), key=misses)


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    draw = random.Random(f"their-own-eyes/{seed}")
    worth = [n["least"] + (n["most"] - n["least"]) * draw.random() for _ in range(2)]
    heeds = n["heeds"] + (1 - n["heeds"]) * draw.random()

    def often(chance, times):
        return sum(draw.random() < chance for _ in range(times))

    def past(mine, other, watched):
        """One sign: what it told him, what it told them, and what he saw of that."""
        chance = [n["right"] if told else 1 - n["right"] for told in (mine, other)]
        seen = often(chance[1], watched)
        belief = (seen + often(chance[1], n["own"] - watched) + 1) / (n["own"] + 2)
        return {"own": often(chance[0], n["own"]), "met": n["own"], "theirs": seen, "seen": watched,
                "acts": worth[1] * (1 - heeds * belief)}

    signs = []
    for _ in range(n["signs"]):
        mine = draw.random() < 0.5
        sign = past(mine, mine if draw.random() < n["alike"] else not mine, n["watched"])
        sign["did"] = often(sign["acts"], n["acts"]) / n["acts"]
        signs.append(sign)
    chosen = best(signs)
    out = {"goes_by_himself": 100.0 * (chosen == "projection"), "goes_by_them": 100.0 * (chosen in LEANS)}
    for moment, (mine, other) in MOMENTS.items():
        sign = past(mine, other, 0 if moment == "hidden" else n["watched"])
        truth = sign["acts"]
        sure = {way: foretells(way, signs, sign) for way in ("counts", "pooled", "projection")}
        sure |= {"their_eyes": foretells(2, signs, sign), "learns": foretells(chosen, signs, sign), "knows": truth}
        out[f"they_{moment}"] = 100 * truth
        for way, chance in sure.items():
            does = worth[0] * (1 - chance)
            out[f"off_{moment}_{way}"] = 100 * abs(chance - truth)
            out[f"brier_{moment}_{way}"] = 100 * (chance - truth) ** 2
            out[f"does_{moment}_{way}"] = 100 * does
            out[f"open_{moment}_{way}"] = 100 * (1 - does) * (1 - truth)
            out[f"twice_{moment}_{way}"] = 100 * does * truth
        for way in WAYS[:4]:
            out[f"closer_{moment}_{way}"] = out[f"off_{moment}_{way}"] - out[f"off_{moment}_learns"]
            out[f"mended_{moment}_{way}"] = out[f"open_{moment}_{way}"] - out[f"open_{moment}_learns"]
            out[f"steps_in_{moment}_{way}"] = out[f"does_{moment}_learns"] - out[f"does_{moment}_{way}"]
    return out
