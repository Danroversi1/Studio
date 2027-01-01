"""Johnny decides himself whom he tells, and when. What does he learn to do, and does it depend on what he wants?

The world is round 52's, played one day at a time (world_env.py). Each day Johnny sees only what he could know:
who is in front of him, whether they ask, the day, how much he carries, how often Marie has said no, how often his
work was used, whether he has told Marie, and whether it has been on air. He tells or he doesn't.

He learns on training stories, by the cross-entropy method (trainloop/learn.py), and is scored on couples and
crashes he never practised on. He is trained three times, each time wanting one thing only, so nobody has to say
how much one weighs against another:

- "home": their evenings are good for Marie
- "work": his findings are used
- "peace": he carries as little as possible

He is compared with a Johnny who follows round 52's rules (he may open up when asked, less the more he carries),
one who tells nobody, one who tells everybody on sight, and one who tells Marie and Ilya on sight and nobody else.

Learning here means finding what works in this world by living it hundreds of times. No real man gets that.
What it shows is what silence costs him, not how he would find out.
"""

import functools
from concurrent.futures import ProcessPoolExecutor

from trainloop.learn import search

from . import world_env
from .one_world import NUMBERS
from .world_env import ASKERS, CLOSE, World

WANTS = ("home", "work", "peace")
SEES = ("day", "hurt", "nos", "used", "marie_told", "aired")
SIZE = 2 * len(ASKERS) + len(SEES)
# Numbers that nothing reads before the crash, so that stories can share their start (tests/test_he_chooses.py).
AFTER = ("share", "stakes", "opens", "unasked", "marie_asks", "ilya_asks", "newscaster_asks", "agent_asks", "armand_asks",
         "jacques_tells", "jacques_answers", "airs", "passes_on", "scrutiny", "public_shame", "knowing")


def chooses(weights):
    """A policy: one leaning for each person, one more when they ask, and one for each thing he knows."""
    people = {who: (weights[2 * i], weights[2 * i + 1]) for i, who in enumerate(ASKERS)}
    rest = list(zip(SEES, weights[2 * len(ASKERS):], strict=True))

    def tells(sees):
        leaning, asked = people[sees["who"]]
        return leaning + asked * sees["asks"] + sum(w * sees[name] for name, w in rest) > 0

    return tells


FIXED = {
    "rules": None,
    "nobody": lambda sees: False,
    "everybody": lambda sees: True,
    "close": lambda sees: sees["who"] in CLOSE,
}


def lived(world, tells):
    players = {"johnny": tells} if tells else {}
    while not world.over:
        world.step(players)
    return world


def mean(values):
    return sum(values) / max(1, len(values))


def got(world, want):
    """What he wanted, as one number: the average over the 60 days."""
    if want == "home":
        return 100 * mean([day["evening"]["value"] for day in world.record if day["evening"]])
    if want == "work":
        return 100 * mean([day["work"]["used"] for day in world.record if day["work"]])
    return -100 * mean([day["hurt"] for day in world.record]) / world.blow


class Practice:
    def __init__(self, want):
        self.want = want

    def __call__(self, weights, start):
        return got(lived(World(start), chooses(weights)), self.want)


def _begin(job):
    return world_env.begin(*job)


def starts(seeds, state):
    with ProcessPoolExecutor() as pool:
        return list(pool.map(_begin, [(seed, state, NUMBERS) for seed in seeds], chunksize=4))


def train(params, seeds, state):
    stories = starts(seeds, state)
    cut = len(stories) * 2 // 3
    learned = {}
    for want in WANTS:
        weights, curve = search(Practice(want), SIZE, stories[:cut], stories[cut:])
        learned[want] = {"weights": weights, "curve": curve}
    return {**state, "he_chooses": learned}


@functools.lru_cache(maxsize=2)
def begins(seed, before):
    return world_env.begin(seed, _state[0], dict(before))


_state = [None]


def world_for(params, seed):
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    _state[0] = params["state"]
    # What is read only after the crash doesn't change how the story starts.
    before = tuple({**n, **{name: NUMBERS[name] for name in AFTER}}.items())
    return World(begins(seed, before), n)


def run(params, seed):
    arm = params["johnny"]
    tells = FIXED[arm] if arm in FIXED else chooses(params["state"]["he_chooses"][arm]["weights"])
    world = lived(world_for(params, seed), tells)
    nights = [day["evening"] for day in world.record if day["evening"]]
    work = [day["work"] for day in world.record if day["work"]]
    knows = world.knows
    told = {who: 100.0 * (who in knows and knows[who][1] == "johnny") for who in ASKERS}
    return {
        **{want: got(world, want) for want in WANTS},
        "faith": 100 * mean([night["faith"] for night in nights]),
        "shared": 100 * mean([night["shared"] for night in nights]),
        "doubts": 100 * mean([day["doubts"] for day in work]),
        **{f"told_{who}": told[who] for who in ASKERS},
        "marie_day": float(knows["marie"][0] if told["marie"] else len(world.days)),
        "aired": 100.0 * bool(world.aired),
        "acted": 100.0 * bool(world.acted),
    }
