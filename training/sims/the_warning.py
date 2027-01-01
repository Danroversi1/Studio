"""The Newscaster warns Johnny before airing it: tell her, or she hears it from me. How long should they give him?

Round 56's Newscaster could only air it or hold it. Here they tell Johnny on the day they hear it that it goes on
air in so many days ("grace"), and then it does. Before that, Johnny follows round 52's rules. Once warned he
tells Marie himself in most stories ("heeds"), and puts it off for part of the time he is given ("puts_off").
If he doesn't heed it, she may still get it out of him by asking, and otherwise hears it on air.

A short grace gets it to her early, while there is something to save. A long one keeps the public shame away. The
arms are the days of grace: 0 is airing at once without a warning. "silent_7" and the like hold the story as long and
say nothing, so that the difference is the warning and not the wait.
"""

import random

from .he_chooses import got, mean, world_for

OURS = {"heeds": 0.8, "puts_off": 0.5}


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


def lived(world, grace, warns, ours, luck):
    n, heeds = world.n, luck.random() < ours["heeds"]

    def heard():
        return world.knows["newscaster"][0] if "newscaster" in world.knows else None

    def tells(sees):
        if sees["who"] == "marie":
            day = heard()
            if warns and heeds and day is not None and world.day >= day + round(ours["puts_off"] * grace):
                return True
        return luck.random() < n["opens"] / (1 + world.johnny.hurt) * (
            1.0 if sees["asks"] else 0.0 if sees["who"] == "marie" else n["unasked"])

    while not world.over:
        world.step({"johnny": tells, "newscaster": lambda sees: world.day >= heard() + grace})
    return world


def run(params, seed):
    ours = {**OURS, **({params["ours"][0]: params["ours"][1]} if params.get("ours") else {})}
    world = lived(world_for(params, seed), params["grace"], params["warns"], ours, random.Random(f"the-warning/{seed}"))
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
