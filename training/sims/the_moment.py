"""The same launch in another public mood. Is the pressure alone the whole picture?

Dan: "the pressure points on their own are an incomplete image of the whole." Launches so far fell on people in no
particular mood. Here a public mood moves slowly over the weeks, between fear (-1) and euphoria (1), and the lab
feels it (mood_lab.py). Both calendar and mood are invented. Studio already collects the real ones: launches and
markets, public surveys, and each character's own media bubble.

- "flat": nobody feels a mood. The rounds before this one.
- "shared": everybody feels the public mood.
- "bubbles": what each one feels is half the public mood and half what only their own bubble brings.
- "apart": Jacques, Armand and the public feel the public mood, and Johnny's bubble brings him the opposite.
- "another": lived as "shared", but counted by a mood nobody felt. It must show nothing.
- "without": one person ("who") feels no mood, everybody else feels the public one.

A week is "hot" when the public mood is above 0, else "cold". Outside canon except how the line was deleted.
"""

import math
import random

from .launch_weeks import WEEK, calendar
from .mood_lab import Lab
from .real_deadlines import PUSHES
from .responsibility import CHOICES, PAST, WAIT
from .the_chain import ACTS, LINKS, gumbel
from .the_middle import NUMBERS

FEEL, LASTS, EVERY, QUIET = 0.5, 0.9, 4, 1.0
PEOPLE = ("johnny", "jacques", "armand", "public")
_story = {}


def train(params, seeds, state):
    """Each chain learns only from its own past."""
    return state


def mood(rng, weeks, lasts=LASTS):
    """A mood for every week. It drifts, so a hot week is usually followed by another."""
    level, out = rng.gauss(0, 1), []
    for _ in range(weeks):
        out.append(math.tanh(level))
        level = lasts * level + math.sqrt(1 - lasts**2) * rng.gauss(0, 1)
    return out


class Story:
    def __init__(self, seed, lasts):
        rng = random.Random(f"the-moment/{seed}")
        self.n = {**NUMBERS, "cares": NUMBERS["cares"] * 2 * rng.random()}
        days = PAST + WAIT
        self.rows = [(rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in CHOICES}, gumbel(rng),
                      [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
                     for _ in range(days)]
        self.kinds = calendar(random.Random(f"the-moment/calendar/{seed}"), days, EVERY)
        weeks = -(-days // WEEK)
        self.moods = {who: mood(random.Random(f"the-moment/{who}/{seed}"), weeks, lasts)
                      for who in ("world", "another", *PEOPLE)}

    def felt(self, arm, week, who=None):
        world = self.moods["world"][week]
        if arm == "flat":
            return None
        if arm == "bubbles":
            return {who: (world + self.moods[who][week]) / 2 for who in PEOPLE}
        if arm == "without":
            return {other: world for other in PEOPLE if other != who}
        return {who: -world if arm == "apart" and who == "johnny" else world for who in PEOPLE}


def per(days, part):
    return 1000.0 * sum(got[part] for got in days) / max(1, len(days))


def run(params, seed):
    key = seed, params.get("lasts", LASTS)
    if _story.get("key") != key:
        _story.update(key=key, story=Story(*key))
    story, arm = _story["story"], params["arm"]
    lab, push = Lab(story.n), params.get("push", PUSHES["severe"])
    counted = story.moods["another" if arm == "another" else "world"]
    weeks = {(busy, hot): [] for busy in (True, False) for hot in (True, False)}
    for day, (row, kind) in enumerate(zip(story.rows, story.kinds, strict=True)):
        busy, week = kind == "launch", day // WEEK
        got = lab.finding(row, push if busy else QUIET, story.felt(arm, week, params.get("who")),
                          params.get("feel", FEEL))
        if day >= PAST:
            weeks[busy, counted[week] > 0].append({**got, "ours": got["harm"] and got["took_out"]})
    every = [got for days in weeks.values() for got in days]
    out = {"harm": per(every, "harm"), "used": per(every, "used") / 10,
           "launch_harm": per(weeks[True, True] + weeks[True, False], "harm")}
    # A story without all four kinds of week can't compare them, and counts as 0 in every comparison.
    # Divide by the share in "full" to read a comparison as harms per 1,000 findings.
    full = all(weeks.values())
    out["full"] = float(full)
    for part in ("harm", "ours"):
        rate = {kind: per(days, part) if full else 0.0 for kind, days in weeks.items()}
        for (busy, hot), value in rate.items():
            out[f"{part}_{'hot' if hot else 'cold'}_{'launch' if busy else 'rest'}"] = value
        in_hot, in_cold = (rate[True, hot] - rate[False, hot] for hot in (True, False))
        out[f"{part}_hotter"] = rate[True, True] - rate[True, False]
        out[f"{part}_launch_in_hot"], out[f"{part}_launch_in_cold"] = in_hot, in_cold
        out[f"{part}_together"] = in_hot - in_cold
    return out
