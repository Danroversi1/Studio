"""Rival launch weeks in the whole world. Was the crash made in one, and what do they do to Johnny afterwards?

Rounds 65 to 67 had the lab alone. This is round 52's world, home included, with the push on Jacques and Armand
following an invented calendar from the first day to the last. Launch weeks have one of round 67's two pushes,
fitted to published studies: 1.45 ("broad") or 3.33 ("severe"). Other weeks have 1.

The crash is where it always was: Jacques asks, Johnny deletes, and the finding turns out wrong. With the push
moving, some days make that likelier than others. "crash_in_launch" says how often it fell in a launch week, and
"another" counts by a calendar nobody felt, as in round 65.

After the crash there are 60 days. "calm" gives the same couple, with the same crash and the same luck, no more
launch weeks. The difference is what the launches still do to them.

Nobody at home knows about the launches. If they reach Marie, they come through Johnny. Outside canon except how
the line was deleted. Every other number is an assumption, ours or an earlier round's.
"""

import pickle
import random

from . import good_word, new_couples, round24, the_world
from .good_word import key
from .launch_weeks import calendar
from .one_johnny import Home
from .one_world import DAYS, NUMBERS, PAST, WAIT, Lab
from .real_deadlines import PUSHES
from .world_env import LUCK, World, draw

EVERY, QUIET = 4, 1.0
_last = {}


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


def before(rng, evenings, n, learned, felt):
    """Up to the crash, or None if it doesn't come about this way."""
    lab, home, night = Lab(n), Home(n, learned), 0
    for i in range(PAST + WAIT):
        n["push"] = felt[i]
        crash = lab.finding(draw(rng))["crash"] and i >= PAST
        if evenings and i % 3 == 2:
            home.evening(evenings[night % len(evenings)])
            night += 1
        if crash:
            return lab, home, night, i
    return None


def begin(seed, state, n, launch):
    """world_env.begin with a push that changes. Gives the start, the calendar, another one, and the crash's day."""
    n = dict(n)
    _, _, evenings = good_word.invitations(
        seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    evenings, learned = list(evenings), state["lessons"][key(["sensitivity", n["sensitivity"]])]
    cares, tries, found = n["cares"], 0, None
    while found is None:
        tries += 1
        rng = random.Random(f"launch-world/{seed}/{tries}")
        n["cares"] = cares * 2 * rng.random()
        kinds, other = (calendar(random.Random(f"launch-world/{which}/{seed}/{tries}"), PAST + WAIT + DAYS + 1, EVERY)
                        for which in ("calendar", "another"))
        found = before(rng, evenings, n, learned, [launch if kind == "launch" else QUIET for kind in kinds])
    lab, home, night, crash = found
    days = [(draw(rng), {pair: rng.random() < chance for pair, chance in the_world.MEETS.items()},
             {name: rng.random() for name in LUCK}) for _ in range(DAYS)]
    coming = [evenings[(night + i) % len(evenings)] for i in range(DAYS // 3)] if evenings else []
    return pickle.dumps((n["cares"], lab, home, coming, days), protocol=pickle.HIGHEST_PROTOCOL), kinds, other, crash


def mean(rows, name):
    return 100 * sum(row[name] for row in rows) / max(1, len(rows))


def run(params, seed):
    launch = params["push"] if params.get("push") else PUSHES[params["scale"]]
    at = seed, launch, repr(params["state"]["lessons"].keys())
    if _last.get("at") != at:
        _last.update(at=at, begun=begin(seed, params["state"], NUMBERS, launch))
    start, kinds, other, crash = _last["begun"]
    named = other if params["arm"] == "another" else kinds
    world = World(start, NUMBERS)
    while not world.over:
        busy = kinds[crash + 1 + world.day] == "launch" and params["arm"] != "calm"
        world.n["push"] = launch if busy else QUIET
        world.step()
    work = {when: [today["work"] for i, today in enumerate(world.record)
                   if today["work"] and (named[crash + 1 + i] == "launch") == (when == "launch")]
            for when in ("launch", "rest")}
    everything, nights = work["launch"] + work["rest"], [t["evening"] for t in world.record if t["evening"]]
    knows = world.knows.get("marie")
    return {
        "crash_in_launch": 100.0 * (named[crash] == "launch"),
        "more_than_chance": 100.0 * (named[crash] == "launch") - 100.0 / EVERY,
        "harm": mean(everything, "harm"),
        "used": mean(everything, "used"),
        "gave_in": mean(everything, "gave_in"),
        "more_harm": mean(work["launch"], "harm") - mean(work["rest"], "harm"),
        "peace": -100.0 * sum(t["hurt"] for t in world.record) / len(world.record) / world.blow,
        "shared": mean(nights, "shared"),
        "marie_value": mean(nights, "value"),
        "marie_faith": mean(nights, "faith"),
        "marie_from_johnny": 100.0 * bool(knows and knows[1] == "johnny"),
        "aired": 100.0 * bool(world.aired),
    }
