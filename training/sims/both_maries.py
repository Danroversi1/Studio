"""Round 59 again, with a learner that doesn't get stuck. Can Johnny learn to sound Marie out?

Round 59's search ended at "never tell her". That is a hill of its own: from there, asking a little more or telling
a little sooner both look worse. Two things are different here, and nothing in the world is:

- Every practice story is lived twice, with a Marie who would stay and with one who would leave, and the two are
  weighed by how many of each there are. A policy is no longer judged by which Marie it happened to meet.
- The search starts four times (trainloop/restarts.py), and the best on the check stories is kept.

He is scored the same way: every story with both Maries, weighed. He never knows which one he is with.
"""

from trainloop.restarts import search

from . import sounds_out
from .he_chooses import got, starts, world_for
from .sounds_out import FIXED, OURS, SIZE, chooses
from .world_env import World



def both(world, way, ours, seed, measure):
    """The measures of one story, over the two Maries. "world" makes a fresh one."""
    total = {}
    for stays, share in ((True, 1 - ours["leaves"]), (False, ours["leaves"])):
        here = world()
        lived = sounds_out.lived(here, way, {**ours, "leaves": 0.0 if stays else 1.0}, seed)
        for name, value in measure(here, *lived).items():
            total[name] = total.get(name, 0.0) + share * value
    return total


class Practice:
    def __call__(self, weights, story):
        seed, start = story
        return both(lambda: World(start), chooses(weights), OURS, seed,
                    lambda world, *_: {"peace": got(world, "peace")})["peace"]


def train(params, seeds, state):
    stories = list(zip(seeds, starts(seeds, state), strict=True))
    cut = len(stories) * 2 // 3
    weights, runs = search(Practice(), SIZE, stories[:cut], stories[cut:], generations=12, tries=64, batch=80)
    return {**state, "sounds_out": {"weights": weights, "runs": runs}}


def measure(world, asked, left, stays):
    knows = world.knows.get("marie")
    return {
        "peace": got(world, "peace"),
        "work": got(world, "work"),
        "asked": float(asked),
        "told": 100.0 * bool(knows),
        "told_day": float(knows[0] if knows else len(world.days) + 1),
        "left": 100.0 * (left is not None),
        "told_who_stays": 100.0 * bool(knows and stays),
    }


def run(params, seed):
    ours = {**OURS, **({params["ours"][0]: params["ours"][1]} if params.get("ours") else {})}
    arm = params["johnny"]
    way = FIXED[arm] if arm in FIXED else chooses(params["state"]["sounds_out"]["weights"])
    return both(lambda: world_for(params, seed), way, ours, seed, measure)
