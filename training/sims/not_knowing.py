"""Johnny has never seen how somebody reads a sign. Does he know that he doesn't know, and does he find out?

In round 99 he filled such blanks from his own life and never doubted it. Here he first gets to know many people, one
after the other. Of each he saw a little or a lot, and each time he finds out how far off he was. The questions are GPT's
of December 28, 2026.

What a sign told him is what it told them, or the opposite. Four ways to expect what they do then:

    counts   what this person does in general
    sure     round 99: whichever reading foretold this person best, a blank filled from his own life
    cautious the same, but at a blank he goes by what this person does in general
    doubts   weighs both readings by what he saw, and by how often this person, and people, read signs as he does

"doubts" knows how likely he is to be wrong, so he can tell when finding out is worth it. Three ways to find out:

    quietly  he learns how they read the sign, and they never know that he looked
    asked    he asks. Now they know that he knows of the problem, and step back. They tell him what they will do
    ignored  he asks, they step back, and no answer comes

"changed": he saw thirty of their times with the sign, and since then it has come to mean the opposite to them. Nothing in
him allows for that.

He is never told when to ask. He does it when he expects more from it than it costs him. Two people stand for any two.
Outside canon, and every number is assumed.
"""

import math
import random

from sims.their_own_eyes import LEANS, believed, line

MOMENTS = ("blank", "blank_same", "blank_differs", "glimpse", "known", "known_differs", "changed")
WAYS = ("counts", "sure", "cautious", "doubts")
OURS = {
    "people": 40,                # how many people he got to know before
    "least": 0.3, "most": 1.0,   # what it is worth to somebody that it gets done; the effort lies between 0 and 1
    "heeds": 0.5,                # the least that somebody lets their belief about him count; the most is wholly
    "right": 0.9,                # how often a sign for "he knows" is right; one for "he doesn't" is wrong as seldom
    "signs": 8,                  # other signs, after which he has seen what a person does
    "alike": 0.8,                # how often a sign means the same to both, over all people
    "unlike": 0.2,               # how far a person may be from that, either way
    "own": 100, "acts": 30,      # how often each met a sign, and how often he saw what they do after one
    "price": 0.02,               # what finding out costs him
}
NOISE = 0.12   # how far what they do may lie from what he expects before he looks for another reading
SEEN = (0, 1, 3, 10, 30)
EFFORTS = [(i + 0.5) / 40 for i in range(40)]


def train(params, seeds, state):
    """Each Johnny learns within his own life."""
    return state


def often(draw, chance, times):
    return sum(draw.random() < chance for _ in range(times))


def one_sign(draw, n, them, same, watched, now=None):
    """What it told him, what he saw of theirs, and what they do. `now`: it has come to mean something else since."""
    mine = draw.random() < 0.5
    told = [mine, mine if same else not mine]
    chance = [n["right"] if t else 1 - n["right"] for t in told]
    after = chance[1] if now is None else (chance[0] if now else 1 - chance[0])
    belief = (often(draw, after, n["own"]) + 1) / (n["own"] + 2)
    return {"own": often(draw, chance[0], n["own"]), "met": n["own"], "theirs": often(draw, chance[1], watched),
            "seen": watched, "acts": them["worth"] * (1 - them["heeds"] * belief), "same": same if now is None else now}


def somebody(draw, n):
    """A person, and eight signs after which he saw what they do."""
    them = {"worth": n["least"] + (n["most"] - n["least"]) * draw.random(),
            "heeds": n["heeds"] + (1 - n["heeds"]) * draw.random(),
            "alike": min(1.0, max(0.0, n["alike"] + n["unlike"] * (2 * draw.random() - 1)))}
    signs = []
    for _ in range(n["signs"]):
        sign = one_sign(draw, n, them, draw.random() < them["alike"], draw.choice(SEEN))
        sign["did"] = often(draw, sign["acts"], n["acts"]) / n["acts"]
        signs.append(sign)
    return them, signs


def reads_alike(sign, prior):
    """How likely it is that the sign tells them what it told him, after what he saw."""
    mine = believed("projection", sign)
    yes, no = sign["theirs"], sign["seen"] - sign["theirs"]
    same, other = prior * mine**yes * (1 - mine) ** no, (1 - prior) * (1 - mine) ** yes * mine**no
    return same / (same + other)


def mixed(signs, shares):
    """What he takes them to believe after each sign, against what they did."""
    points = []
    for sign, share in zip(signs, shares, strict=True):
        mine = believed("projection", sign)
        points.append((share * mine + (1 - share) * (1 - mine), sign["did"]))
    return points


def knows_them(signs, prior, weight):
    """How often this person reads as he does, and what they do at each belief. What they did tells him both, so he
    goes back and forth between the two a few times."""
    alike = prior
    for _ in range(4):
        saw = [reads_alike(s, alike) for s in signs]
        points = mixed(signs, saw)
        shares = []
        for sign, share in zip(signs, saw, strict=True):
            mine = believed("projection", sign)
            same, other = (weighs * math.exp(-(((line(points, at) - sign["did"]) / NOISE) ** 2)) + 1e-9
                           for weighs, at in ((share, mine), (1 - share, 1 - mine)))
            shares.append(same / (same + other))
        alike = (weight * prior + sum(shares)) / (weight + len(signs))
        points = mixed(signs, shares)
    return alike, points


def doubts(signs, at, prior, weight):
    """Both readings, how likely the first is, and what he expects if they know that he knows."""
    alike, points = knows_them(signs, prior, weight)
    share, mine = reads_alike(at, alike), believed("projection", at)
    return line(points, mine), line(points, 1 - mine), share, line(points, 1.0)


def foretells(way, signs, at):
    return line([(believed(way, s), s["did"]) for s in signs], believed(way, at))


def best(signs):
    def misses(way):
        return sum((foretells(way, signs[:i] + signs[i + 1:], s) - s["did"]) ** 2 for i, s in enumerate(signs))
    return min(("counts", "projection", "pooled", *LEANS), key=misses)


def life(draw, n):
    """What he learns about people from those he knew: how often they read as he does, and how much that differs."""
    past = []
    for _ in range(n["people"]):
        them, signs = somebody(draw, n)
        new = one_sign(draw, n, them, draw.random() < them["alike"], draw.choice(SEEN))
        past.append((signs, new, often(draw, new["acts"], n["acts"]) / n["acts"]))

    def misses(prior, weight):
        total = 0.0
        for signs, new, did in past:
            one, other, share, _ = doubts(signs, new, prior, weight)
            total += (share * one + (1 - share) * other - did) ** 2
        return total
    if not past:
        return 0.5, 2
    return min(((prior, weight) for prior in (0.5, 0.65, 0.8, 0.9, 0.97) for weight in (2, 8, 32)),
               key=lambda pair: misses(*pair))


def finds_out(worth, them, at, view, price):
    """Over all efforts: what comes of never finding out, of finding out when he thinks it pays, and of always doing so."""
    one, other, share, aware = view
    expects = share * one + (1 - share) * other
    truth, stepped_back = at["acts"], them["worth"] * (1 - them["heeds"])
    true_reading = one if at["same"] else other
    keys = ("value", "open", "asks")
    sums = {(way, when): dict.fromkeys(keys, 0.0) for way in ("never", "quietly", "asked", "ignored") for when in ("picks", "always")}

    def add(key, does, comes, effort, asks):
        s = sums[key]
        s["value"] += worth * (1 - (1 - does) * (1 - comes)) - does * effort - price * asks
        s["open"] += (1 - does) * (1 - comes)
        s["asks"] += asks

    for effort in EFFORTS:
        def acts(chance, effort=effort):
            return float(effort < worth * (1 - chance))

        def gets(chance, effort=effort):
            return max(worth - effort, worth * chance)
        plain = acts(expects)
        gain = {"quietly": share * gets(one) + (1 - share) * gets(other) - gets(expects) - price,
                "asked": aware * worth + (1 - aware) * max(worth - effort, 0.0) - gets(expects) - price}
        gain["ignored"] = gain["asked"]
        for when in ("picks", "always"):
            add(("never", when), plain, truth, effort, 0)
            for way in ("quietly", "asked", "ignored"):
                if when == "picks" and gain[way] <= 0:
                    add((way, when), plain, truth, effort, 0)
                elif way == "quietly":
                    add((way, when), acts(true_reading), truth, effort, 1)
                elif way == "ignored":
                    add((way, when), acts(aware), stepped_back, effort, 1)
                else:   # they say what they will do, and he does it if they won't
                    if_not = float(effort < worth)
                    s = sums[way, when]
                    s["value"] += stepped_back * worth + (1 - stepped_back) * if_not * (worth - effort) - price
                    s["open"] += (1 - stepped_back) * (1 - if_not)
                    s["asks"] += 1
    return {key: {k: 100 * v / len(EFFORTS) for k, v in s.items()} for key, s in sums.items()}


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    draw = random.Random(f"not-knowing/{seed}")
    prior, weight = life(draw, n)
    worth = n["least"] + (n["most"] - n["least"]) * draw.random()
    them, signs = somebody(draw, n)
    chosen = best(signs)
    out = {"learned_alike": 100 * prior}
    for moment in MOMENTS:
        same = {"blank_same": True, "blank_differs": False, "known_differs": False, "changed": True}.get(moment, draw.random() < them["alike"])
        watched = {"glimpse": 1, "known": 30, "known_differs": 30, "changed": 30}.get(moment, 0)
        at = one_sign(draw, n, them, same, watched, now=False if moment == "changed" else None)
        view = doubts(signs, at, prior, weight)
        one, other, share, _ = view
        plain = foretells("counts", signs, at)
        sure = foretells(chosen, signs, at)
        expects = {"counts": plain, "sure": sure, "cautious": sure if watched else plain, "doubts": share * one + (1 - share) * other}
        for way, chance in expects.items():
            out[f"off_{moment}_{way}"] = 100 * abs(chance - at["acts"])
            out[f"brier_{moment}_{way}"] = 100 * (chance - at["acts"]) ** 2
        for way in WAYS[:3]:
            out[f"better_{moment}_{way}"] = out[f"brier_{moment}_{way}"] - out[f"brier_{moment}_doubts"]
        if moment == "known_differs":
            off_himself = 100 * abs(foretells("projection", signs, at) - at["acts"])
        out[f"wrong_{moment}"] = 100 * (1 - share)
        found = finds_out(worth, them, at, view, n["price"])
        for way in ("quietly", "asked", "ignored"):
            picks, always, never = found[way, "picks"], found[way, "always"], found["never", "picks"]
            rate = picks["asks"] / 100
            out[f"asks_{moment}_{way}"] = picks["asks"]
            out[f"gains_{moment}_{way}"] = picks["value"] - never["value"]
            out[f"chance_{moment}_{way}"] = rate * (always["value"] - never["value"])
            out[f"picks_well_{moment}_{way}"] = out[f"gains_{moment}_{way}"] - out[f"chance_{moment}_{way}"]
            out[f"open_{moment}_{way}"] = picks["open"]
            out[f"mended_{moment}_{way}"] = never["open"] - picks["open"]
        out[f"open_{moment}_never"] = found["never", "picks"]["open"]
    # The two halves of what was made canon on December 28, 2026, checked again in every later round.
    out["canon_sees"] = off_himself - out["off_known_differs_doubts"]
    out["canon_limit"] = out["off_changed_doubts"] - out["off_changed_counts"]
    return out
