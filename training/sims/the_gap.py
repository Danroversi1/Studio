"""Armand lives in a bubble. What if he is wrong about how the public feels?

Round 71 gave everybody the same public mood, or a bubble of their own that was mixed with it. Here Armand's mood is
what his bubble tells him, and it can be the opposite of what the public feels. Johnny, Jacques and the public feel
the public mood. Lab, launches and strength of a mood are round 71's (mood_lab.py, the_moment.py), all invented.

Still moods: "public" and "armand" are each hopeful (+LEVEL) or afraid (-LEVEL) for the whole story. When the two
differ there is a gap.

Moving moods, to see whether it helps him to be in step with the public:

- "reads": he always feels what the public feels.
- "shifted": he feels the same public mood, but from another part of the story, half of it away. It lasts as long and
  swings as far, and has nothing to do with the public of that week.
- "opposite": he always feels the reverse.

Too much caution now has a price as well. "lost" counts sound findings nobody got to use, and "value" is round 72's
account, in hundredths of a percent of the company's value per finding: a finding that is used is worth something, a
check takes time and loses half of what being out in a rival's launch week brings, and a harm nobody was warned of
costs what a crash cost Boeing. "value_promised" is the same account for a company that promised a date. Outside canon.
"""

import random

from .ceo_mind import CRASH, PROMISE, RIVAL, value
from .launch_weeks import WEEK, calendar
from .mood_lab import Lab
from .real_deadlines import PUSHES
from .responsibility import CHOICES, PAST, WAIT
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel
from .the_middle import NUMBERS
from .the_moment import EVERY, FEEL, LASTS, QUIET, mood

LEVEL = 0.8
DAYS = PAST + WAIT
WEEKS = -(-DAYS // WEEK)


def train(params, seeds, state):
    """Each chain learns only from its own past."""
    return state


class Story:
    def __init__(self, seed):
        rng = random.Random(f"the-gap/{seed}")
        self.n = {**NUMBERS, "cares": NUMBERS["cares"] * 2 * rng.random()}
        self.rows = [(rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in CHOICES}, gumbel(rng),
                      [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
                     for _ in range(DAYS)]
        self.kinds = calendar(random.Random(f"the-gap/calendar/{seed}"), DAYS, EVERY)
        self.moods = mood(random.Random(f"the-gap/mood/{seed}"), WEEKS, LASTS)


def feels(params, moods, week):
    """What the public feels in a week, and what Armand does."""
    if "public" in params:
        return params["public"] * params.get("level", LEVEL), params["armand"] * params.get("level", LEVEL)
    here = moods[week]
    return here, {"reads": here, "shifted": moods[(week + WEEKS // 2) % WEEKS], "opposite": -here}[params["bubble"]]


def run(params, seed):
    story = Story(seed)
    lab, push, days = Lab(story.n), params.get("push", PUSHES["severe"]), []
    for day, (row, kind) in enumerate(zip(story.rows, story.kinds, strict=True)):
        public, armand = feels(params, story.moods, day // WEEK)
        got = lab.finding(row, push if kind == "launch" else QUIET,
                          {"johnny": public, "jacques": public, "public": public, "armand": armand},
                          params.get("feel", FEEL))
        wrong = row[0] < story.n["shaky"] and row[1] < WRONG_IF_SHAKY
        if day >= PAST:
            days.append((kind == "launch", push, {**got, "lost": not wrong and not got["used"]}))
    out = {}
    for name, rows in (("", days), ("launch_", [day for day in days if day[0]]),
                       ("rest_", [day for day in days if not day[0]])):
        out.update({name + part: 1000.0 * sum(got[part] for _, _, got in rows) / max(1, len(rows))
                    for part in ("harm", "lost", "used", "checked")})
        for account, late in (("value", RIVAL), ("value_promised", PROMISE)):
            out[name + account] = 100 * value(rows, late, params.get("harm", CRASH)) if rows else 0.0
    return out
