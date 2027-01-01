"""We assumed every number in this world. If all of them are wrong at once, does telling Marie still pay? And which
numbers matter most?

Each story gets a world of its own. Every number is moved at random, up to twice or down to half of ours. For a
chance or a share it is the odds that move, so it stays between 0 and 1. In that world Johnny lives the same 60
days twice: once by round 52's rules, and once telling Marie and Ilya on sight and nobody else ("telling").
"pays" is the difference, for each of round 53's three wants.

Which numbers matter is measured on training couples. In each story one number at a time is drawn afresh and
everything else is left alone. The total effect of a number is half the mean squared change in what telling pays,
over the variance of what it pays (Jansen's estimator, in Saltelli et al. 2010). It counts what the number does
together with others. They can add up to more than one. A number from before the crash can also change which
finding goes wrong, and so the whole story. "luck" is the same measure for new luck with all numbers unchanged.
It is the yardstick: a number below it moves the outcome less than chance does.

Marie's lessons were learned for a few values of her sensitivity only, so that one is drawn from those. The number
of findings in a day isn't used in this world and stays.
"""

import json
import pickle
import random
from concurrent.futures import ProcessPoolExecutor

from . import good_word, new_couples, round24
from .good_word import key
from .he_chooses import FIXED, WANTS, got, lived, mean
from .one_world import DAYS, NUMBERS
from .the_world import MEETS
from .world_env import LUCK, World, before, draw

MOVED = tuple(name for name in NUMBERS if name != "findings")
TRIES, TOP, WIDTH = 60, 5, 2.0


def moved(name, u, width, lessons):
    ours = NUMBERS[name]
    if name == "sensitivity":
        return lessons[min(int(u * len(lessons)), len(lessons) - 1)]
    by = width ** (2 * u - 1)
    if 0 < ours < 1:
        odds = ours / (1 - ours) * by
        return odds / (1 + odds)
    return ours * by


def lessons(state, width):
    """The sensitivities Marie has lessons for, within reach of ours."""
    known = [json.loads(name) for name in state["lessons"]]
    return sorted(change[1] for change in known
                  if change and change[0] == "sensitivity" and 1 / width <= change[1] / NUMBERS["sensitivity"] <= width)


class Story:
    """One couple. Their invitations are worked out once and then met by as many worlds as we like."""

    def __init__(self, seed, state):
        _, _, evenings = good_word.invitations(
            seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
        self.seed, self.state, self.evenings, self.found = seed, state, list(evenings), {}

    def pays(self, n, luck=0):
        """What telling pays in this world for each want, or None if no crash comes about."""
        at = (luck, *n.values())
        if at not in self.found:
            self.found[at] = self._pays(dict(n), luck)
        return self.found[at]

    def _pays(self, n, luck):
        learned, cares = self.state["lessons"][key(["sensitivity", n["sensitivity"]])], n["cares"]
        for tries in range(1, TRIES + 1):
            rng = random.Random(f"all-at-once/{self.seed}/{luck}/{tries}")
            n["cares"] = cares * 2 * rng.random()
            found = before(rng, self.evenings, n, learned)
            if found:
                break
        else:
            return None
        days = [(draw(rng), {pair: rng.random() < chance for pair, chance in MEETS.items()},
                 {name: rng.random() for name in LUCK}) for _ in range(DAYS)]
        lab, home, night = found
        start = _packed(n["cares"], lab, home, self.evenings, night, days)
        told, ruled = (lived(World(start, n), FIXED[arm]) for arm in ("close", "rules"))
        return {want: got(told, want) - got(ruled, want) for want in WANTS}


def _packed(cares, lab, home, evenings, night, days):
    coming = [evenings[(night + i) % len(evenings)] for i in range(DAYS // 3)] if evenings else []
    return pickle.dumps((cares, lab, home, coming, days), protocol=pickle.HIGHEST_PROTOCOL)


def world(place, width, known, fixed=()):
    return {**NUMBERS, **{name: NUMBERS[name] if name in fixed else moved(name, place[name], width, known)
                          for name in MOVED}}


def places(rng):
    return {name: rng.random() for name in MOVED}


def somewhere(story, rng, width, known):
    """A random world in which the crash comes about, and what telling pays there."""
    while True:
        place = places(rng)
        pays = story.pays(world(place, width, known))
        if pays:
            return place, pays


def _one_by_one(job):
    seed, state = job
    story, rng, known = Story(seed, state), random.Random(f"all-at-once/places/{seed}"), lessons(state, WIDTH)
    place, pays = somewhere(story, rng, WIDTH, known)
    changes = {name: story.pays(world({**place, name: rng.random()}, WIDTH, known)) for name in MOVED}
    changes["luck"] = story.pays(world(place, WIDTH, known), luck=1)
    return pays, changes


def train(params, seeds, state):
    with ProcessPoolExecutor() as pool:
        rows = list(pool.map(_one_by_one, [(seed, state) for seed in seeds], chunksize=2))
    matters = {}
    for want in WANTS:
        middle = mean([pays[want] for pays, _ in rows])
        spread = mean([(pays[want] - middle) ** 2 for pays, _ in rows])
        matters[want] = {
            name: round(mean([(new[name][want] - pays[want]) ** 2 for pays, new in rows if new[name]]) / 2 / spread, 4)
            for name in (*MOVED, "luck")}
    total = {name: sum(matters[want][name] for want in WANTS) for name in MOVED}
    return {**state, "matters": matters, "order": sorted(MOVED, key=lambda name: -total[name])}


_last = {}


def story_of(seed, state):
    """The arms of a round meet the same couple one after the other, so the last one is kept."""
    if seed not in _last:
        _last.clear()
        _last[seed] = Story(seed, state)
    return _last[seed]


def run(params, seed):
    state, width = params["state"], params.get("width", WIDTH)
    story, rng, known = story_of(seed, state), random.Random(f"all-at-once/places/{seed}"), lessons(state, width)
    place, pays = somewhere(story, rng, width, known)
    top = state["order"][:TOP]
    fixed = {"all": (), "top_ours": top, "rest_ours": [name for name in MOVED if name not in top]}
    here = pays if params["moves"] == "all" else story.pays(world(place, width, known, fixed[params["moves"]]))
    ours = story.pays(NUMBERS)
    # A story without a crash under these numbers has nothing to compare, and counts as unchanged.
    here, ours = here or pays, ours or here or pays
    return {
        **{f"pays_{want}": here[want] for want in WANTS},
        **{f"no_worse_{want}": 100.0 * (here[want] >= 0) for want in WANTS},
        **{f"off_{want}": abs(here[want] - ours[want]) for want in WANTS},
    }
