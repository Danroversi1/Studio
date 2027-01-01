"""Armand counts what the market really takes from a company, or what he fears it will. What does he do with a warning?

Every finding stands for one release that he can make, check or hold back. Everything he wants is now counted in
percent of the company's value, with sizes taken from real markets (the sources are in the round's developers.md):

- "late": what it takes from him not to have his own release out in a week when a rival launches. In 2026 the 20
  days on which OpenAI or Anthropic launched took 0.2% from Alphabet on average, which is no more than any other
  day. A company that has to announce that a promised product is late loses 5.25%.
- "harm": what a release that does harm, with nobody warned, takes from him. Boeing lost 11% in two days after the
  second 737 MAX crash.

"measured" counts a rival's launch as the 0.2% it took. "feared" counts it as if he were breaking a promise
of his own. They are one man in one lab: Johnny, Jacques, the public and the push on them are the same in both arms.
Armand learns by round 69's method, on practice stories only.

Each arm is then scored by what the market would really have taken: "value" if the rival's launch was just that,
and "value_promised" if he had promised a date. Launches and all stories are invented. What the lab leaves out:
a harm that people were warned of costs him nothing here. Outside canon.
"""

from concurrent.futures import ProcessPoolExecutor

from trainloop.restarts import search

from .armand_learns import CHECK, LATE, SIZE, Armand, share
from .armand_learns import Story as Before
from .the_middle import NUMBERS

RIVAL, PROMISE, CRASH, PUSH = 0.2, 5.25, 11.0, 3.33
WORTH = 1.0
MINDS = {"measured": (RIVAL, CRASH), "feared": (PROMISE, CRASH)}
GRID = {
    **{mind: (*costs, WORTH) for mind, costs in MINDS.items()},
    **{f"{mind}/harm/{harm}": (MINDS[mind][0], harm, WORTH) for mind in MINDS for harm in (5.5, 22.0)},
    **{f"{mind}/worth/{worth}": (*MINDS[mind], worth) for mind in MINDS for worth in (0.3, 3.0)},
}


class Story(Before):
    def __init__(self, seed):
        super().__init__(seed, PUSH)


def value(days, late, harm, worth=WORTH):
    """What a finding did for the company's value, on average, in percent."""
    return sum((worth + busy * late * (1 - LATE * got["checked"])) * got["used"] - CHECK * got["checked"]
               - NUMBERS["effort"] * got["told"] - harm * got["harm"] for busy, _, got in days) / len(days)


class Practice:
    def __init__(self, costs):
        self.costs = costs

    def __call__(self, weights, story):
        return value(story.lived(Armand(weights)), *self.costs)


def train(params, seeds, state):
    with ProcessPoolExecutor() as pool:
        stories = list(pool.map(Story, seeds, chunksize=8))
    cut = len(stories) * 2 // 3
    learned = {}
    for name, costs in GRID.items():
        weights, runs = search(Practice(costs), SIZE, stories[:cut], stories[cut:], starts=2, generations=10,
                               tries=40, keep=6, batch=96)
        learned[name] = {"weights": weights, "best": [run["best"] for run in runs]}
    return {**state, "ceo_mind": learned}


_story = {}


def run(params, seed):
    if _story.get("seed") != seed:
        _story.update(seed=seed, story=Story(seed))
    mind, harm, worth = params["mind"], params.get("harm", CRASH), params.get("worth", WORTH)
    name = f"{mind}/harm/{harm}" if harm != CRASH else f"{mind}/worth/{worth}" if worth != WORTH else mind
    days = _story["story"].lived(Armand(params["state"]["ceo_mind"][name]["weights"]))
    launch, rest = [got for busy, _, got in days if busy], [got for busy, _, got in days if not busy]
    every = launch + rest
    return {
        "harm": share(every, "harm"),
        "launch_harm": share(launch, "harm"),
        "rest_harm": share(rest, "harm"),
        "launch_told": share(launch, "told", "knew"),
        "rest_told": share(rest, "told", "knew"),
        "told_gap": share(rest, "told", "knew") - share(launch, "told", "knew"),
        "launch_checked": share(launch, "checked"),
        "rest_checked": share(rest, "checked"),
        "launch_used": share(launch, "used"),
        "used": share(every, "used"),
        "value": 100 * value(days, RIVAL, harm, worth),
        "value_promised": 100 * value(days, PROMISE, harm, worth),
    }
