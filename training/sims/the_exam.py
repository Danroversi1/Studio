"""The night's findings, once more, all at the same time on couples nobody has met and in worlds we didn't choose.

Rounds 53, 57, 61 and 63 each tested a finding with our numbers and moved one number at a time. Round 55 moved all
of them, for one finding. Here every one of the four stands in a world of its own for each story: all 36 numbers at
random between half and twice ours, as in round 55, and the same for how often Johnny heeds a warning and how much
an evasive answer hurts. Marie always stays, as in canon.

The arms are round 63's. "gap" is what Johnny telling Marie himself is worth in that world, and "closed" the part of
it that the others get to, in points out of 100 of the blow.
"""

import pickle
import random

from .all_at_once import TRIES, WIDTH, lessons, places, world
from .all_at_once import Story as Couple
from .good_word import key
from .he_chooses import WANTS, got
from .one_world import DAYS
from .the_world import MEETS
from .who_saves import OURS, lived
from .world_env import LUCK, World, before, draw

MOVERS = {"nobody": (), "marie": ("marie",), "ilya": ("ilya",), "newscaster": ("newscaster",),
          "all_three": ("marie", "ilya", "newscaster"), "himself": ("himself",)}


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


def begin(couple, n, luck):
    """The couple up to the crash in this world, and the luck of the days after it, or None if none comes about."""
    learned, cares = couple.state["lessons"][key(["sensitivity", n["sensitivity"]])], n["cares"]
    for tries in range(1, TRIES + 1):
        rng = random.Random(f"the-exam/{couple.seed}/{luck}/{tries}")
        n = {**n, "cares": cares * 2 * rng.random()}
        found = before(rng, couple.evenings, n, learned)
        if found:
            break
    else:
        return None
    days = [(draw(rng), {pair: rng.random() < chance for pair, chance in MEETS.items()},
             {name: rng.random() for name in LUCK}) for _ in range(DAYS)]
    lab, home, night = found
    evenings = couple.evenings
    coming = [evenings[(night + i) % len(evenings)] for i in range(DAYS // 3)] if evenings else []
    return pickle.dumps((n["cares"], lab, home, coming, days), protocol=pickle.HIGHEST_PROTOCOL)


_last = {}


def met(seed, state, width):
    """A couple in a world of their own. The arms of a round meet them one after the other, so the last is kept."""
    if (seed, width) not in _last:
        _last.clear()
        couple, known, tries = Couple(seed, state), lessons(state, width), 0
        while True:
            tries += 1
            rng = random.Random(f"the-exam/places/{seed}/{tries}")
            n = world(places(rng), width, known)
            start = begin(couple, n, tries)
            if start:
                break
        odds = OURS["heeds"] / (1 - OURS["heeds"]) * width ** (2 * rng.random() - 1)
        ours = {**OURS, "heeds": odds / (1 + odds), "evades": OURS["evades"] * width ** (2 * rng.random() - 1)}
        _last[seed, width] = start, n, ours, {}
    return _last[seed, width]


def run(params, seed):
    start, n, ours, found = met(seed, params["state"], params.get("width", WIDTH))
    for arm in ("nobody", params["arm"], "himself"):
        if arm not in found:
            here = lived(World(start, n), MOVERS[arm], ours, seed)
            found[arm] = {want: got(here, want) for want in WANTS}
    nobody, mine, himself = (found[arm] for arm in ("nobody", params["arm"], "himself"))
    return {
        **mine,
        **{f"no_worse_{want}": 100.0 * (mine[want] >= nobody[want]) for want in WANTS},
        "gap": himself["peace"] - nobody["peace"],
        "closed": mine["peace"] - nobody["peace"],
        "short": himself["peace"] - mine["peace"],
    }
