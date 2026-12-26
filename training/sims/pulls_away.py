"""Closer to canon than rounds 58 to 60: Marie never leaves for good. She may pull away for a while and come back.
And Johnny counts her evenings as well as what he carries. What does he learn to do then?

On hearing it from Johnny, some Maries ("hurts") need time: for "away" days there are no evenings and no comfort at
home, and he can't carry less than "loss", in blows as heavy as the crash. Then she comes back, with the hurt she
had. If she hears it on air, it takes her twice as long. The others stay close all along. He can't know which Marie
he is with, and can sound her out as in round 59, with answers that are right three times in four.

He is trained on two wants. "his": to carry little, as in rounds 59 and 60. "both": that, and good evenings for
Marie. The two are measured differently, so her evenings are counted five times: in round 53, telling her made a
difference of about 55 to him and 11 to her. An evening while she is away counts as nothing, neither good nor bad.

The learner is round 60's: every practice story is lived with both Maries, and the search starts three times.
"""

import random

from trainloop.restarts import search

from . import at_work
from .he_chooses import got, mean, starts, world_for
from .she_leaves import Gone
from .sounds_out import SIZE, asks_once, chooses
from .world_env import World

OURS = {"hurts": 0.75, "away": 21, "right": 0.75, "wonders": 0.25, "loss": 1.0}
WANTS = {"his": 0.0, "both": 5.0}
FIXED = {
    "at_once": lambda sees, stays: "tell",
    "never": lambda sees, stays: "wait",
    "asks_once": asks_once,
}


def lived(world, way, ours, seed, stays):
    """60 days with a Marie who stays close or one who needs time. Returns how often he asked and her days away."""
    luck = random.Random(f"pulls-away/{seed}")
    answers = [luck.random() < ours["right"] for _ in world.days]
    asked = warm = away = 0
    until, home, n = None, world.home, world.n

    def tells(sees):
        nonlocal asked, warm
        if sees["who"] != "marie":
            return sees["who"] == "ilya"
        act = way({"day": sees["day"], "hurt": sees["hurt"] / world.blow, "asked": asked / 2, "warm": warm / 2}, stays)
        if act == "ask" and world.coming and world.day % 3 == 0:
            warm += 1 if answers[asked] == stays else -1
            asked += 1
            world.home.carried += ours["wonders"] * n["sensitivity"] * at_work.SURE
        return act == "tell"

    while not world.over:
        world.step({"johnny": tells})
        if until is None and not stays and "marie" in world.knows:
            until = world.day + ours["away"] * (1 if world.knows["marie"][1] == "johnny" else 2)
            world.home = Gone(n)
        if until is not None and world.day < until:
            away += 1
            world.johnny.hurt = max(world.johnny.hurt, ours["loss"] * world.blow)
            world.record[-1]["hurt"] = world.johnny.hurt
        elif world.home is not home:
            world.home = home
    return asked, away


def measure(world, asked, away):
    knows = world.knows.get("marie")
    return {
        **{want: got(world, want) for want in ("peace", "home", "work")},
        "faith": 100 * mean([day["evening"]["faith"] for day in world.record if day["evening"]]),
        "asked": float(asked),
        "told": 100.0 * bool(knows),
        "told_day": float(knows[0] if knows else len(world.days) + 1),
        "away": float(away),
    }


def both(fresh, way, ours, seed):
    """One story over the two Maries, weighed by how many of each there are."""
    total = {}
    for stays, share in ((True, 1 - ours["hurts"]), (False, ours["hurts"])):
        world = fresh()
        for name, value in measure(world, *lived(world, way, ours, seed, stays)).items():
            total[name] = total.get(name, 0.0) + share * value
    return total


class Practice:
    def __init__(self, hers):
        self.hers = hers

    def __call__(self, weights, story):
        seed, start = story
        found = both(lambda: World(start), chooses(weights), OURS, seed)
        return found["peace"] + self.hers * found["home"]


def train(params, seeds, state):
    stories = list(zip(seeds, starts(seeds, state), strict=True))
    cut = len(stories) * 2 // 3
    learned = {}
    for want, hers in WANTS.items():
        weights, runs = search(Practice(hers), SIZE, stories[:cut], stories[cut:], starts=3, generations=10, tries=64,
                               batch=64)
        learned[want] = {"weights": weights, "runs": runs}
    return {**state, "pulls_away": learned}


def run(params, seed):
    ours = {**OURS, **({params["ours"][0]: params["ours"][1]} if params.get("ours") else {})}
    arm = params["johnny"]
    way = FIXED[arm] if arm in FIXED else chooses(params["state"]["pulls_away"][arm]["weights"])
    found = both(lambda: world_for(params, seed), way, ours, seed)
    return {**found, "both": found["peace"] + WANTS["both"] * found["home"]}
