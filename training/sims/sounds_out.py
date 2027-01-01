"""Johnny doesn't know how Marie will take it. Can he learn to sound her out first, and is it worth it?

Round 58 showed that telling her pays or not by whether she stays. Johnny can't know that. Here one Marie in four
would leave on hearing it from him, and the others would stay. On any evening of an invitation he can sound her out: ask
in general what she would do if somebody had done such a thing. Her answer is warm or cold, and right about what she
would do three times in four ("right"). Each time it makes her wonder, and hurts her as an evasive answer does in
round 57. He can tell her on any day. Ilya hears it on sight and nobody else does.

So waiting buys him knowledge and costs him time. Each day he sees the day, what he carries, how often he has sounded
her out, and how many more of her answers were warm than cold. He wants to carry little. His policy has two parts, one
that says when to tell and one that says when to ask. It is learned as in round 53, on training stories.

It is compared with telling her on sight, with never telling her, with asking once and telling her if she is warm,
and with a Johnny who knows from the start what she would do ("knowing"). Nobody can do better than the last.
"""

import random

from trainloop.learn import search

from . import at_work
from .he_chooses import got, starts, world_for
from .she_leaves import Gone
from .world_env import World

OURS = {"leaves": 0.25, "right": 0.75, "wonders": 0.25, "loss": 1.0}
SEES = ("day", "hurt", "asked", "warm")
SIZE = 2 * (1 + len(SEES))


def chooses(weights):
    half = SIZE // 2

    def way(sees, stays):
        tell, ask = (part[0] + sum(w * sees[name] for name, w in zip(SEES, part[1:], strict=True))
                     for part in (weights[:half], weights[half:]))
        return "tell" if tell > 0 else "ask" if ask > 0 else "wait"

    return way


def asks_once(sees, stays):
    if not sees["asked"]:
        return "ask"
    return "tell" if sees["warm"] > 0 else "wait"


FIXED = {
    "at_once": lambda sees, stays: "tell",
    "never": lambda sees, stays: "wait",
    "asks_once": asks_once,
    "knowing": lambda sees, stays: "tell" if stays else "wait",
}


def lived(world, way, ours, seed):
    luck = random.Random(f"sounds-out/{seed}")
    stays = luck.random() >= ours["leaves"]
    answers = [luck.random() < ours["right"] for _ in world.days]
    asked, warm, left, n = 0, 0, None, world.n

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
        if left is None and not stays and "marie" in world.knows:
            left, world.home = world.day, Gone(n)
        if left is not None:
            world.johnny.hurt = max(world.johnny.hurt, ours["loss"] * world.blow)
            world.record[-1]["hurt"] = world.johnny.hurt
    return asked, left, stays


class Practice:
    def __call__(self, weights, story):
        seed, start = story
        world = World(start)
        lived(world, chooses(weights), OURS, seed)
        return got(world, "peace")


def train(params, seeds, state):
    stories = list(zip(seeds, starts(seeds, state), strict=True))
    cut = len(stories) * 2 // 3
    weights, curve = search(Practice(), SIZE, stories[:cut], stories[cut:], generations=16, tries=96, batch=160)
    return {**state, "sounds_out": {"weights": weights, "curve": curve}}


def run(params, seed):
    ours = {**OURS, **({params["ours"][0]: params["ours"][1]} if params.get("ours") else {})}
    arm = params["johnny"]
    way = FIXED[arm] if arm in FIXED else chooses(params["state"]["sounds_out"]["weights"])
    world = world_for(params, seed)
    asked, left, stays = lived(world, way, ours, seed)
    knows = world.knows.get("marie")
    return {
        "peace": got(world, "peace"),
        "work": got(world, "work"),
        "asked": float(asked),
        "told": 100.0 * bool(knows),
        "told_day": float(knows[0] if knows else len(world.days) + 1),
        "left": 100.0 * (left is not None),
        "told_who_stays": 100.0 * bool(knows and stays),
        "stays": 100.0 * stays,
    }
