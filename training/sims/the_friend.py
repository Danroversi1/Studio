"""The Newscaster knows, and is Johnny's friend. What does a journalist learn to do who wants both?

Until now the Newscaster put it on air on any day with a fixed chance. Here they choose, day by day, from what they
can know: how long they have held the story, the day, whether a rumour is going round, and whether Johnny has told
Marie himself, which a friend would hear from him. Johnny follows round 52's rules.

They want two things, half and half, each as a number out of 100: that the story gets out, and that their friend
carries as little as possible ("friend": how much less than the whole blow, on average). What differs is the hurry:

- "hurry": every day the story is out counts, as with a rival about to have it
- "time": it only has to be out by day 60

One policy is learned for each, by the same search as in round 53, on training stories, and scored on couples they
never practised on. No policy is told that Marie matters. It can only find that out through what Johnny carries.

They are compared with round 52's Newscaster, with one who airs it on the day they hear it, and one who never does.
"""

from trainloop.learn import search

from .he_chooses import got, mean, starts, world_for
from .world_env import World

# How much of the wanting goes to the story, and whether every day counts.
WANTS = {"hurry": (0.5, True), "time": (0.5, False)}
SEES = ("day", "held", "rumour", "marie_told")
SIZE = 1 + len(SEES)
FIXED = {"rules": None, "at_once": lambda sees: True, "never": lambda sees: False}


def chooses(weights):
    def airs(sees):
        return weights[0] + sum(w * sees[name] for name, w in zip(SEES, weights[1:], strict=True)) > 0

    return airs


def lived(world, airs):
    """60 days in which the Newscaster also sees whether Johnny has told Marie."""
    def newscaster(sees):
        marie = world.knows.get("marie")
        return airs({**sees, "marie_told": float(bool(marie) and marie[1] == "johnny")})

    players = {"newscaster": newscaster} if airs else {}
    while not world.over:
        world.step(players)
    return world


def wants(world):
    days = len(world.days)
    share_out = 100 * (days - world.aired[0] + 1) / days if world.aired else 0.0
    return share_out, 100.0 * bool(world.aired), 100 + got(world, "peace")


class Practice:
    def __init__(self, story, hurry):
        self.story, self.hurry = story, hurry

    def __call__(self, weights, start):
        share_out, aired, friend = wants(lived(World(start), chooses(weights)))
        return self.story * (share_out if self.hurry else aired) + (1 - self.story) * friend


def train(params, seeds, state):
    stories = starts(seeds, state)
    cut = len(stories) * 2 // 3
    learned = {}
    for name, want in WANTS.items():
        weights, curve = search(Practice(*want), SIZE, stories[:cut], stories[cut:], generations=12)
        learned[name] = {"weights": weights, "curve": curve}
    return {**state, "the_friend": learned}


def run(params, seed):
    arm = params["newscaster"]
    airs = FIXED[arm] if arm in FIXED else chooses(params["state"]["the_friend"][arm]["weights"])
    world = lived(world_for(params, seed), airs)
    share_out, aired, friend = wants(world)
    marie = world.knows.get("marie")
    return {
        "out": share_out,
        "friend": friend,
        "aired": aired,
        "day": float(world.aired[0] if aired else len(world.days) + 1),
        "marie_from_air": 100.0 * bool(marie and marie[1] == "air"),
        "marie_from_johnny": 100.0 * bool(marie and marie[1] == "johnny"),
        "home": got(world, "home"),
        "work": got(world, "work"),
        "harm": 100 * mean([day["work"]["harm"] for day in world.record if day["work"]]),
        "acted": 100.0 * bool(world.acted),
    }
