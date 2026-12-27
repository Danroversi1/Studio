"""Public anger, the first dial. Does it matter that Armand hears of it in the right week?

Fear and anger are kept apart. Fear is what the public accepts, and Armand knows it here (round 79). Anger comes on
top: one week in STARTS something that isn't his doing angers people, and half of it is gone after HALF weeks.

Anger has one road, the one with the better evidence: angry people punish the company they hold responsible (Coombs
and Holladay 2007, doi 10.1108/13632540710843913). Society answers a mistake with chance 0.5 + s * (0.5 - acceptance)
+ HARDER * anger, at most 1. Angry people are also said to see less risk (Lerner and Keltner 2001). A registered
replication (Lu and others 2025, doi 10.1037/pspp0000586) found that for good and unclear events, not for bad ones,
so it is left out.

The lab, the people, the launches (one week in four), Armand's use of what he hears and the account are round 79's.
He hears of the anger from a contact at the start of each week. Every world is lived on the same draws:

- "untold": people are angry, and nobody tells him;
- "told": he hears how angry they are, each week;
- "shuffled": he hears the same reports in the wrong weeks, in blocks of four, eight times over.

Told against untold is what anger does to him. Told against shuffled is what the right moment adds, and only that can
earn the dial its place. An answer of society is charged by its chance and not by a draw, which leaves less noise.
An "angry" week is one with anger at 0.5 or more. HARDER, HALF and STARTS are invented. Outside canon.
"""

import random

from .ceo_mind import CRASH, RIVAL, value
from .launch_weeks import WEEK
from .real_deadlines import PUSHES
from .responsibility import PAST, WAIT
from .the_moment import QUIET
from .who_he_serves import (  # noqa: F401
    CHANNELS,
    CHECK,
    OURS,
    Lab,
    World,
    changed,
    train,
)

HARDER, HALF, STARTS = 0.25, 4.0, 16
WEEKS, BLOCK, SHUFFLES = -(-WAIT // WEEK), 4, 8


def angers(seed, half=HALF):
    """How angry the public is in each week, from 0 to 1."""
    rng, level, out = random.Random(f"angry-weeks/{seed}"), 0.0, []
    # It has been going on since before the story begins.
    for _ in range(52 + WEEKS):
        level = 1.0 if rng.random() < 1 / STARTS else level * 0.5 ** (1 / half)
        out.append(level)
    return out[-WEEKS:]


def shuffled(rng, weeks):
    blocks = [weeks[i:i + BLOCK] for i in range(0, len(weeks), BLOCK)]
    rng.shuffle(blocks)
    return [level for block in blocks for level in block]


def answers(accepts, anger, params):
    harder = params.get("harder", HARDER)
    return min(1.0, 0.5 + params.get("s", 1.0) * (0.5 - accepts) + harder * anger)


def live(world, told, params):
    """One story. "told" is the anger he hears of in each week after PAST. What people really feel isn't given."""
    lab, days = Lab(world.n), []
    for day, row in enumerate(world.rows):
        busy, moods, counts, heard = world.launches[day], {"armand": world.attitude[day // WEEK]}, 1.0, None
        if day >= PAST:
            heard = told[(day - PAST) // WEEK]
            counts = answers(world.accepts, heard, params) / 0.5
            moods["public"] = 2 * (world.accepts - 0.5)
        got = lab.finding(row, params.get("push", PUSHES["severe"]) if busy else QUIET, moods, counts)
        if day >= PAST:
            days.append((day, busy, {**got, "heard": heard}))
    return days


def account(world, days, anger, params):
    """Per 1,000 findings: the loss in percent of the company's value, and what happened."""
    ours, per = {**OURS, **params.get("ours", {})}, 1000.0 / len(days)
    costs = ours["inquiry"] * CHECK + ours["suspends"]
    out = {"answer": 0.0, "angry_harm": 0.0}
    for day, _, got in days:
        level = anger[(day - PAST) // WEEK]
        weight = 1.0 if got["harm"] else ours["smaller"] if got["bare"] and world.out[day] < ours["comes_out"] else 0.0
        out["answer"] += per * weight * costs * (answers(world.accepts, level, params) - 0.5)
        out["angry_harm"] += per * (got["harm"] and level >= 0.5)
    ledger = [(busy, None, got) for _, busy, got in days]
    out["loss"] = out["answer"] - 1000.0 * value(ledger, RIVAL, params.get("crash", CRASH))
    for part in ("harm", "needless", "checked", "used"):
        out[part] = per * sum(got[part] for _, _, got in days)
    return out


def run(params, seed):
    world, anger = World(seed), angers(seed, params.get("half", HALF))
    rng = random.Random(f"angry-weeks/shuffle/{seed}")
    copies = [shuffled(rng, anger) for _ in range(SHUFFLES)]
    told, untold = live(world, anger, params), live(world, [0.0] * WEEKS, params)
    hears, deaf = account(world, told, anger, params), account(world, untold, anger, params)
    wrong = [account(world, live(world, copy, params), anger, params) for copy in copies]
    out = {f"told_{part}": amount for part, amount in hears.items()}
    for part, amount in hears.items():
        out[f"untold_{part}"] = deaf[part]
        out[f"shuffled_mean_{part}"] = sum(got[part] for got in wrong) / SHUFFLES
        out[f"hearing_{part}"] = deaf[part] - amount
        out[f"moment_{part}"] = out[f"shuffled_mean_{part}"] - amount
    out["angry_weeks"] = 100.0 * sum(level >= 0.5 for level in anger) / WEEKS
    angry = [[day for day in days if anger[(day[0] - PAST) // WEEK] >= 0.5] for days in (told, untold)]
    met, other = changed(*angry)
    out["angry_met"], out["angry_changed"] = float(met), float(other)
    # Above 0 on average means that more than 5 in 100 of these choices change, over all worlds together.
    out["beyond_5"] = other - 0.05 * met
    if params.get("light"):
        return out
    calm = {**params, "harder": 0.0}
    out["calm_changes"] = float(changed(live(world, anger, calm), live(world, copies[0], calm))[1])
    out["leaks"] = float(sum(got["heard"] != anger[(day - PAST) // WEEK] for day, _, got in told))
    return out
