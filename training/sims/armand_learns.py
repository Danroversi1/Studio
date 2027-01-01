"""Armand learns what to do with a finding and a warning. What he learns depends on what a harm weighs for him.

The lab is round 66's, as an environment (lab_env.py). Every story has its own calendar, invented as before, and its
own launch-week push, anywhere from 1 to 5, which covers both of round 67's. Armand sees whether he was warned,
how hard today pushes, and how far Jacques has been right. He decides whether to go ahead, check or stop, and
whether to tell the public what he knows.

What he wants is what the chain already gives him: a finding used is worth 1 plus the push, and a check and a
warning cost what they cost there. Two things come on top.

- "late": a check takes time, so a checked finding brings only part of the push. This is the part that is
  lost. On a quiet day that is little, and in a launch week it is a lot.
- "price": what it costs him when a finding does harm and nobody was warned.

He is trained once for each price in PRICES, on practice stories only, from two starts (trainloop/restarts.py).
The prices were chosen by trying fixed rules on the practice stories 90000 to 90599. "some" lies where telling
pays him on a quiet day and may not in a launch week.

"blind" is trained the same way at the same price, but sees the average push every day. The difference to the
Armand who sees the push is what reading the week is worth to him.

Learning here means trying policies on hundreds of practice stories. No real person gets that. It shows what
his wants make worth doing, not how he would come to it. Outside canon.
"""

import random
from concurrent.futures import ProcessPoolExecutor

from trainloop.restarts import search

from .lab_env import Lab
from .launch_weeks import calendar
from .responsibility import CHOICES, PAST, WAIT
from .the_chain import ACTS, LINKS, gumbel
from .the_middle import NUMBERS

EVERY, QUIET, HARDEST = 4, 1.0, 5.0
PRICES = {"nothing": 0.0, "some": 3.5, "much": 15.0, "most": 60.0}
LATE = 0.5
SIZE = 13
CHECK = LINKS[1][2]["check"] * NUMBERS["check_times"]


class Armand:
    """Two leanings to go ahead or check, each moved by what he sees, and one to tell."""

    def __init__(self, w, sees_push=True):
        self.w, self.sees_push = w, sees_push

    def push(self, sees):
        return sees["push"] - 2.0 if self.sees_push else 0.0

    def acts(self, sees):
        told, push, w = sees["told"], self.push(sees), self.w
        ahead = w[0] + w[1] * told + w[2] * push + w[3] * told * push + w[4] * sees["hope"]
        check = w[5] + w[6] * told + w[7] * push + w[8] * told * push + w[9] * sees["hope"]
        return "aside" if max(ahead, check) < 0 else "rely" if ahead >= check else "check"

    def tells(self, sees):
        return self.w[10] + self.w[11] * self.push(sees) + self.w[12] * sees["checked"] > 0


class Story:
    def __init__(self, seed, launch=None):
        rng = random.Random(f"armand-learns/{seed}")
        self.n = {**NUMBERS, "cares": NUMBERS["cares"] * 2 * rng.random()}
        drawn = QUIET + (HARDEST - QUIET) * rng.random()
        self.launch = launch or drawn
        self.rows = [(rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in CHOICES}, gumbel(rng),
                      [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
                     for _ in range(PAST + WAIT)]
        self.kinds = calendar(random.Random(f"armand-learns/calendar/{seed}"), PAST + WAIT, EVERY)

    def lived(self, armand):
        lab = Lab(self.n)
        days = [(kind == "launch", push, lab.finding(row, push, armand)) for row, kind in zip(self.rows, self.kinds, strict=True)
                for push in [self.launch if kind == "launch" else QUIET]]
        return days[PAST:]


def pays(days, price, late):
    """What a finding brought him, on average."""
    return sum((1 + push * (1 - late * got["checked"])) * got["used"] - CHECK * got["checked"] - NUMBERS["effort"] * got["told"] - price * got["harm"]
               for _, push, got in days) / len(days)


class Practice:
    def __init__(self, price, sees_push=True):
        self.price, self.sees_push = price, sees_push

    def __call__(self, weights, story):
        return pays(story.lived(Armand(weights, self.sees_push)), self.price, LATE)


def train(params, seeds, state):
    with ProcessPoolExecutor() as pool:
        stories = list(pool.map(Story, seeds, chunksize=8))
    cut = len(stories) * 2 // 3
    learned = {}
    for name, sees_push, price in [*((name, True, price) for name, price in PRICES.items()),
                                   ("blind", False, PRICES[BLIND])]:
        weights, runs = search(Practice(price, sees_push), SIZE, stories[:cut], stories[cut:], starts=2, generations=10,
                               tries=40, keep=6, batch=96)
        learned[name] = {"weights": weights, "best": [run["best"] for run in runs]}
    return {**state, "armand_learns": learned}


BLIND = "some"
_story = {}


def share(rows, part, whole=None):
    return 100.0 * sum(got[part] for got in rows) / max(1, sum(got[whole] for got in rows) if whole else len(rows))


def run(params, seed):
    at = seed, params.get("push")
    if _story.get("at") != at:
        _story.update(at=at, story=Story(*at))
    story, arm = _story["story"], params["armand"]
    armand = None
    if arm != "usual":
        armand = Armand(params["state"]["armand_learns"][arm]["weights"], arm != "blind")
    days = story.lived(armand)
    launch, rest = [got for busy, _, got in days if busy], [got for busy, _, got in days if not busy]
    every = launch + rest
    return {
        "harm": share(every, "harm"),
        "used": share(every, "used"),
        "launch_harm": share(launch, "harm"),
        "launch_ahead": share(launch, "ahead", "warned"),
        "rest_ahead": share(rest, "ahead", "warned"),
        "launch_told": share(launch, "told", "knew"),
        "rest_told": share(rest, "told", "knew"),
        "checked": share(every, "checked"),
        **{f"pay_{name}": 100 * pays(days, price, params.get("late", LATE)) for name, price in PRICES.items()},
    }
