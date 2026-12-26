"""Who can save Johnny and Marie? The three people who could move him, compared in the same stories.

Marie always stays, as in canon. Johnny follows round 52's rules unless somebody moves him:

- "marie": she asks what is wrong on every evening of an invitation, and not only once her faith has gone (round 57).
  An evasive answer hurts her a little.
- "ilya": told, Ilya urges him to tell her.
- "newscaster": told, they warn him that it goes on air in a week (round 61). Without that, they air it as in round 52.

A Johnny who is urged or warned heeds it in most stories ("heeds"), the same draw for both, and lets three days go
by first ("puts_off"). He can be moved by several of them. In "himself" nobody has to: he tells Marie and Ilya on
day 1 and nobody else.
"""

import random

from . import at_work
from .he_chooses import got, mean, world_for

OURS = {"heeds": 0.8, "puts_off": 3, "evades": 0.25, "grace": 7}


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


def lived(world, movers, ours, seed):
    luck, n, knows = random.Random(f"who-saves/{seed}"), world.n, world.knows
    heeds = luck.random() < ours["heeds"]

    def moved(who):
        return who in movers and who in knows and knows[who][1] == "johnny" and world.day >= knows[who][0] + ours["puts_off"]

    def tells(sees):
        draws = luck.random(), luck.random()
        if "himself" in movers:
            return sees["who"] in ("marie", "ilya")
        opens = n["opens"] / (1 + world.johnny.hurt)
        if sees["who"] != "marie":
            return draws[1] < opens * (1.0 if sees["asks"] else n["unasked"])
        if heeds and (moved("ilya") or moved("newscaster")):
            return True
        if "marie" not in movers:
            return bool(sees["asks"]) and draws[1] < opens
        if not world.coming or world.day % 3:
            return False
        if draws[1] < opens:
            return True
        world.home.carried += ours["evades"] * n["sensitivity"] * at_work.SURE
        return False

    players = {"johnny": tells}
    if "newscaster" in movers:
        players["newscaster"] = lambda sees: world.day >= knows["newscaster"][0] + ours["grace"]
    while not world.over:
        world.step(players)
    return world


def run(params, seed):
    ours = {**OURS, **({params["ours"][0]: params["ours"][1]} if params.get("ours") else {})}
    world = lived(world_for(params, seed), params["movers"], ours, seed)
    knows = world.knows.get("marie")
    johnny = bool(knows and knows[1] == "johnny")
    return {
        **{want: got(world, want) for want in ("home", "work", "peace")},
        "faith": 100 * mean([day["evening"]["faith"] for day in world.record if day["evening"]]),
        "from_johnny": 100.0 * johnny,
        "from_air": 100.0 * bool(knows and knows[1] == "air"),
        "day": float(knows[0] if knows else len(world.days) + 1),
        "aired": 100.0 * bool(world.aired),
    }
