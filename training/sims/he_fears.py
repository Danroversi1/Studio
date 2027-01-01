"""Johnny is afraid to tell Marie. What does it take for him to find out that he is wrong?

Round 53's Johnny learns by living hundreds of stories, both ways in each. Nobody gets that. This one learns only
from what happens to him. He lives 40 practice stories one after the other. In each he tells Marie on day 1 or he
keeps it from her for good, whichever he expects to hurt less, and then moves that expectation a fifth of the way
to what he felt. If he keeps it, she may still hear it from the broadcast. He starts out fearing that telling
hurts one and a half times as much as the crash itself.

An expectation he never tests is never corrected. Denrell and March (2001) call this the hot stove effect: we
avoid what once burned us, so we don't find out when it has cooled. Fazio, Eiser and Shook (2004) saw it in the
laboratory. Levine and Cohen (2018) found that people expect honesty to go worse than it does.

What each Johnny can learn from ("learns"):

- "telling": only from having told her himself. If she finds out, he blames the silence.
- "found_out": also from being found out. What he feels once she knows, however she came to know, tells him
  what it is like when she knows.
- "once": as "telling", but in story 5 he tells her whatever he expects.
- "hears": as "telling", but at story 5 somebody who told hears him out, and how that went counts as one of his own.

The practice stories come from the round's training couples. Then he lives one story with a couple he never
practised on, and that one is scored. With whom else he talks follows round 52's rules.
"""

import math
import random
from concurrent.futures import ProcessPoolExecutor

from . import world_env
from .he_chooses import got, lived, mean, world_for
from .one_world import NUMBERS
from .world_env import World

STORIES, PUSHED = 40, 5
OURS = {"fears": 1.5, "expects": 0.5, "moves": 0.2, "noise": 0.05}


def talks(world, tells_marie, luck):
    """Marie is his choice. Everybody else goes by round 52's rules."""
    n = world.n

    def tells(sees):
        if sees["who"] == "marie":
            return tells_marie
        return luck.random() < n["opens"] / (1 + world.johnny.hurt) * (1.0 if sees["asks"] else n["unasked"])

    return tells


def felt(world):
    """How much he carried, in blows: before she knew, and from then on. None if there was no such time."""
    hurt = [day["hurt"] / world.blow for day in world.record]
    day = world.knows["marie"][0] if "marie" in world.knows else len(hurt) + 1
    return [mean(part) if part else None for part in (hurt[:day - 1], hurt[day - 1:])] + [(day - 1) / len(hurt)]


def _both(job):
    seed, state = job
    start, out = world_env.begin(seed, state, NUMBERS), {}
    for name, tells_marie in (("kept", False), ("told", True)):
        world = World(start)
        out[name] = felt(lived(world, talks(world, tells_marie, random.Random(f"he-fears/{seed}"))))
    return out


def train(params, seeds, state):
    with ProcessPoolExecutor() as pool:
        return {**state, "he_fears": list(pool.map(_both, [(seed, state) for seed in seeds], chunksize=4))}


def practise(stories, rng, learns, ours, count=STORIES):
    """His expectations after his own stories, and the first story in which he told her."""
    telling, keeping, first = ours["fears"], ours["expects"], None

    def noise():
        return -math.log(-math.log(1 - rng.random() * (1 - 1e-12))) * ours["noise"]

    def tells():
        return telling - noise() < keeping - noise()

    for number in range(1, count + 1):
        story = stories[int(rng.random() * len(stories))]
        other = stories[int(rng.random() * len(stories))]
        if learns == "hears" and number == PUSHED:
            telling += ours["moves"] * (other["told"][1] - telling)
        if tells() or learns == "once" and number == PUSHED:
            first = first or number
            telling += ours["moves"] * (story["told"][1] - telling)
            continue
        before, after, share = story["kept"]
        if after is None or learns == "found_out":
            if before is not None:
                keeping += ours["moves"] * (before - keeping)
            if after is not None:
                telling += ours["moves"] * (after - telling)
        else:
            whole = share * (before or 0.0) + (1 - share) * after
            keeping += ours["moves"] * (whole - keeping)
    return tells(), telling, keeping, first


def run(params, seed):
    ours = {**OURS, **({params["ours"][0]: params["ours"][1]} if params.get("ours") else {})}
    rng = random.Random(f"he-fears/life/{seed}")
    told, telling, keeping, first = practise(params["state"]["he_fears"], rng, params["learns"], ours)
    world = world_for(params, seed)
    lived(world, talks(world, told, random.Random(f"he-fears/{seed}")))
    knows = world.knows.get("marie")
    return {
        "tells": 100.0 * told,
        "never": 100.0 * (first is None),
        "first": float(first or STORIES + 1),
        "expects_telling": telling,
        "expects_keeping": keeping,
        **{want: got(world, want) for want in ("home", "work", "peace")},
        "faith": 100 * mean([day["evening"]["faith"] for day in world.record if day["evening"]]),
        "found_out": 100.0 * bool(knows and knows[1] == "air"),
    }
