"""Round 71 again, with a price on caution. Does a fearful public mood still look safe?

In round 71 a rival's launch did far less harm in a fearful week than in a hopeful one, but nothing in that lab made
caution expensive. Here the stories, launches, moods and people are the same kind (the_moment.py, on new seeds), and
each week is also counted in round 72's money, in hundredths of a percent of the company's value per finding: a finding
that is used is worth something, a check takes time and loses half of what being out in a rival's launch week brings,
and a harm nobody was warned of costs what a crash cost Boeing. "promised" is the same for a company that promised a
date. "extra" is what every check costs on top, in percent of the company's value: the price of fear that we haven't
measured. Raising it shows how expensive caution must be before the hopeful week is the better one.

A week is "hot" when the public mood is above 0, else "cold". A story without all four kinds of week counts as 0 in
every comparison, as in round 71; "full" is the share of the others. "another" counts by a mood nobody felt.
Outside canon.
"""

from .ceo_mind import CRASH, PROMISE, RIVAL, value
from .launch_weeks import WEEK
from .mood_lab import Lab
from .real_deadlines import PUSHES
from .responsibility import PAST
from .the_moment import FEEL, LASTS, QUIET, Story

_story = {}


def train(params, seeds, state):
    """Each chain learns only from its own past."""
    return state


def worth(rows, late, harm, extra):
    return 100 * (value(rows, late, harm) - extra * sum(got["checked"] for _, _, got in rows) / len(rows))


def run(params, seed):
    if _story.get("key") != seed:
        _story.update(key=seed, story=Story(seed, LASTS))
    story, push = _story["story"], params.get("push", PUSHES["severe"])
    lab, weeks = Lab(story.n), {(busy, hot): [] for busy in (True, False) for hot in (True, False)}
    counted = story.moods["another" if params["arm"] == "another" else "world"]
    for day, (row, kind) in enumerate(zip(story.rows, story.kinds, strict=True)):
        busy, week = kind == "launch", day // WEEK
        got = lab.finding(row, push if busy else QUIET, story.felt("shared", week), params.get("feel", FEEL))
        if day >= PAST:
            weeks[busy, counted[week] > 0].append((busy, push if busy else QUIET, got))
    full = all(weeks.values())
    money = params.get("harm", CRASH), params.get("extra", 0.0)
    out = {"full": float(full)}
    for (busy, hot), rows in weeks.items():
        name = f"{'launch' if busy else 'rest'}_{'hot' if hot else 'cold'}"
        for part in ("harm", "used", "checked"):
            out[f"{name}_{part}"] = 1000.0 * sum(got[part] for _, _, got in rows) / len(rows) if full else 0.0
        for account, late in (("value", RIVAL), ("promised", PROMISE)):
            out[f"{name}_{account}"] = worth(rows, late, *money) if full else 0.0
    for kind in ("launch", "rest"):
        for part in ("harm", "used", "checked", "value", "promised"):
            out[f"{kind}_fear_{part}"] = out[f"{kind}_cold_{part}"] - out[f"{kind}_hot_{part}"]
    return out
