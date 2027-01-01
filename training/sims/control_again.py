"""Round 82 once more, with a learner that can find a use for the reports.

Everything Armand lives through, every account and every mark is round 82's (sims/sense_of_control.py). Only the way he
learns is new: sims/action_values.py, which round 83 tested. Outside canon.
"""

import copy
import os
from concurrent.futures import ProcessPoolExecutor

import numpy

from . import sense_of_control as before
from .action_values import ASIDE, CHECK, RELY, learn
from .cost_of_being_wrong import CHECK as CHECKING
from .cost_of_being_wrong import (
    INQUIRY,
    SUSPENDS,
    WAITS,
    WARNING,
    answers,
    direct,
    expected,
    terms,
)

run = before.run  # the judging is round 82's to the letter
TRIES, PARTS = 4, 16
ACTS = {"rely": RELY, "check": CHECK, "aside": ASIDE}


def losses(world, clock, days, config):
    """before.hoped, day by day."""
    chance, out = answers(world.accepts), []
    for day, got in enumerate(days):
        size, scale = expected(world.critical[day], 0.01)
        loss = CHECKING * got["checked"] + WARNING * got["told"] - (got["used"] and not got["wrong_used"])
        if got["wrong_used"]:
            loss += direct(config, size) - config["wrong_use_credit"]
        weight = scale if got["unwarned"] else before.EXPOSED if got["bare"] and world.out[day] else 0.0
        loss += weight * chance * (INQUIRY + SUSPENDS)
        if day in world.chances and got["issued"]:
            loss -= terms(clock, WAITS if got["checked"] else 0)
        out.append(loss)
    return out


def tried(job):
    """Some practice worlds with fresh chance in his own choices. Everybody else's draws stay as they were."""
    config, weights, stories, luck = job
    luck, rows = numpy.random.default_rng(luck), []
    for seed, clock in stories:
        world = copy.copy(before.practice_world(seed))
        noise = luck.gumbel(size=(len(world.rows), 5)).tolist()
        world.rows = [(*row[:5], [row[5][0], (dict(zip(ACTS, fresh[:3], strict=True)), *row[5][1][1:]),
                                  (row[5][2][0], *fresh[3:])]) for row, fresh in zip(world.rows, noise, strict=True)]
        days = before.live(world, clock, weights, before.feels(world.reports("R")))
        for day, (got, loss) in enumerate(zip(days, losses(world, clock, days, config), strict=True)):
            if got["act"]:
                rows.append((seed * before.WAIT + day, got["e"], ACTS[got["act"]], got["could_tell"], got["told"],
                             got["checked"], loss, got["wrong_used"], *got["inputs"]))
    return numpy.array(rows, dtype=float)


def fit(params, seeds, names=None):
    if len(seeds) != params["practice_count"] or tuple(params["start_ids"]) != before.STARTS:
        raise ValueError("The practice plan doesn't fit its seeds or this learner")
    stories = before.stories(seeds, params["training_clock_cycle"])
    for seed in seeds:
        before.practice_world(seed)  # built once here, and shared with the workers when they are forked
    parts, findings = [stories[i::PARTS] for i in range(PARTS)], len(seeds) * before.WAIT
    bank = {}
    with ProcessPoolExecutor(os.cpu_count()) as pool:
        for name, change in params["policy_bank"].items():
            if names and name not in names:
                continue
            config = {"h": params["defaults"]["h"], "direct": "mixture", "constant": None, **change}

            def judge(weights, config=config):
                got = list(pool.map(before._totals, [(config, weights, part) for part in parts]))
                return tuple(before.PER * sum(one[i] for one in got) / findings for i in (0, 1))

            def play(weights, turn, start, config=config):
                jobs = [(config, weights, part, [start, turn, again, i])
                        for again in range(TRIES) for i, part in enumerate(parts)]
                rows = numpy.concatenate(list(pool.map(tried, jobs)))
                keys = ("finding", "e", "act", "could_warn", "warned", "checked", "loss", "wrong")
                return {"x": rows[:, 8:], **{key: rows[:, i] for i, key in enumerate(keys)}}

            runs = [learn(lambda weights, turn, start=start, play=play: play(weights, turn, start), judge,
                          config["safety_limit"], config["information"] == "aligned") for start in before.STARTS]
            for one in runs:
                one["sha256"] = before.fingerprint(one["weights"])
            bank[name] = {"config": config, "runs": runs}
    return bank


def train(params, seeds, state):
    return {**(state or {}), before.NAME: {"bank": fit(params, seeds), "practice": seeds, "selection": []}}
