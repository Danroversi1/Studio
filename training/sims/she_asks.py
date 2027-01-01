"""Marie doesn't know what is wrong. When does she learn to ask, and can asking still save them?

In round 52 she asks only on an evening when she has lost faith in him, and then half the time. Here she chooses on
every evening of an invitation, from what she can know: the day, whether he came last time, how often he has come,
what she carries herself, and how often she asked and got no answer. She wants good evenings.

Asked, Johnny opens up as in round 52: less readily the more he carries. If he evades her, it hurts her a little
("evades", as a share of what a broken word does when she was sure of him). Everybody else goes by round 52's rules,
and Johnny tells Marie only when she asks.

Her policy is learned as in round 53, on training couples, and scored on others. She is compared with round 52's
Marie, one who never asks, and one who asks every time. In "he_tells" she doesn't need to: he tells her on day 1.
"""

import random

from trainloop.learn import search

from . import at_work
from .he_chooses import got, lived, mean, starts, world_for
from .world_env import World

EVADES = 0.25
SEES = ("day", "came", "comes", "carries", "asked")
SIZE = 1 + len(SEES)


def chooses(weights):
    def asks(sees):
        return weights[0] + sum(w * sees[name] for name, w in zip(SEES, weights[1:], strict=True)) > 0

    return asks


class Marie:
    """Her side of the evenings, and Johnny's answers to her and the others."""

    def __init__(self, world, asks, evades, seed):
        self.world, self.asks, self.evades = world, asks, evades
        self.luck, self.asked, self.first = random.Random(f"she-asks/{seed}"), 0, None

    def sees(self):
        nights = [day["evening"]["came"] for day in self.world.record if day["evening"]]
        return {
            "day": self.world.day / len(self.world.days),
            "came": float(nights[-1]) if nights else 1.0,
            "comes": mean(nights) if nights else 1.0,
            "carries": self.world.home.carried,
            "asked": self.asked / 10,
        }

    def answers(self, sees):
        n, draws = self.world.n, (self.luck.random(), self.luck.random())
        opens = n["opens"] / (1 + self.world.johnny.hurt)
        if sees["who"] != "marie":
            return draws[1] < opens * (1.0 if sees["asks"] else n["unasked"])
        if self.asks == "he_tells":
            return True
        if not self.world.coming or self.world.day % 3:
            return False
        if self.asks == "rules":
            asks = not self.world.home.has_faith() and draws[0] < n["marie_asks"]
        else:
            asks = self.asks(self.sees())
        if not asks:
            return False
        self.asked += 1
        self.first = self.first or self.world.day
        if draws[1] < opens:
            return True
        self.world.home.carried += self.evades * n["sensitivity"] * at_work.SURE
        return False


FIXED = {"rules": "rules", "he_tells": "he_tells", "never": lambda sees: False, "always": lambda sees: True}


class Practice:
    def __init__(self, evades):
        self.evades = evades

    def __call__(self, weights, start):
        world = World(start)
        return got(lived(world, Marie(world, chooses(weights), self.evades, len(start)).answers), "home")


def train(params, seeds, state):
    stories = starts(seeds, state)
    cut = len(stories) * 2 // 3
    weights, curve = search(Practice(EVADES), SIZE, stories[:cut], stories[cut:], generations=12)
    return {**state, "she_asks": {"weights": weights, "curve": curve}}


def run(params, seed):
    arm = params["marie"]
    asks = FIXED[arm] if arm in FIXED else chooses(params["state"]["she_asks"]["weights"])
    world = world_for(params, seed)
    marie = Marie(world, asks, params.get("evades", EVADES), seed)
    lived(world, marie.answers)
    knows = world.knows.get("marie")
    days = len(world.days)
    told = bool(knows and knows[1] == "johnny")
    return {
        **{want: got(world, want) for want in ("home", "work", "peace")},
        "faith": 100 * mean([day["evening"]["faith"] for day in world.record if day["evening"]]),
        "asked": float(marie.asked),
        "first": float(marie.first or days + 1),
        "told": 100.0 * told,
        "told_day": float(knows[0] if told else days + 1),
        "told_early": 100.0 * (told and knows[0] <= 10),
        "from_air": 100.0 * bool(knows and knows[1] == "air"),
    }
