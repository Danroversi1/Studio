"""What if Marie may leave him when she hears it? How likely must that be before keeping silent pays?

So far telling her could hurt, but it had no way to go wrong for good. Here it has. The moment Marie knows, from
whomever, she leaves with some chance ("leaves"). From then on there are no evenings and nobody who eases him at
home, and he never again carries less than the loss: "loss", in blows as heavy as finding out about the crash. Ilya
can ease the rest, but not that. If she hears it from the broadcast and not from him, the chance that she stays is
smaller by "worse", because he kept it from her.

Johnny goes one of three ways:

- "tells": Marie and Ilya on sight, nobody else (what round 53 learned)
- "all_but_her": Ilya on sight, nobody else. Nothing in this world lets it reach her then
- "slips": round 52's rules for everybody but Marie, whom he never tells. It can come out on air

He wants to carry little, or his work to be used. Marie's own evenings can't be compared once she has left.
Whether she would leave is the director's to say. This only asks what it would take.
"""

import random

from .he_chooses import got, world_for

OURS = {"leaves": 0.0, "loss": 1.0, "worse": 0.5}
WAYS = {
    "tells": lambda sees: sees["who"] in ("marie", "ilya"),
    "all_but_her": lambda sees: sees["who"] == "ilya",
    "slips": None,
}


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


class Gone:
    """Home without Marie."""

    def __init__(self, n):
        self.n, self.carried, self.told = n, 1e9, True

    def is_told(self):
        pass

    def has_faith(self):
        return False

    def evening(self, invitation, commitment=1.0):
        return {"yes": False, "shared": False, "came": False, "faith": False, "value": 0.0, "his_hurt": 0.0}


def lived(world, tells, ours, luck):
    """60 days. Returns the day on which she left, or None."""
    draw, left, n = luck.random(), None, world.n

    def slips(sees):
        opens = n["opens"] / (1 + world.johnny.hurt) * (1.0 if sees["asks"] else n["unasked"])
        return luck.random() < opens and sees["who"] != "marie"

    tells = tells or slips
    while not world.over:
        world.step({"johnny": tells})
        knows = world.knows.get("marie")
        if left is None and knows and knows[0] == world.day:
            stays = (1 - ours["leaves"]) * (1.0 if knows[1] == "johnny" else 1 - ours["worse"] * (ours["leaves"] > 0))
            if draw >= stays:
                left, world.home = world.day, Gone(world.n)
        if left is not None:
            world.johnny.hurt = max(world.johnny.hurt, ours["loss"] * world.blow)
            world.record[-1]["hurt"] = world.johnny.hurt
    return left


def run(params, seed):
    ours = {**OURS, "leaves": params["leaves"],
            **({params["ours"][0]: params["ours"][1]} if params.get("ours") else {})}
    world = world_for(params, seed)
    left = lived(world, WAYS[params["johnny"]], ours, random.Random(f"she-leaves/{seed}"))
    knows = world.knows.get("marie")
    return {
        "peace": got(world, "peace"),
        "work": got(world, "work"),
        "home": got(world, "home"),
        "left": 100.0 * (left is not None),
        "knows": 100.0 * bool(knows),
        "last_peace": -100 * world.record[-1]["hurt"] / world.blow,
    }
