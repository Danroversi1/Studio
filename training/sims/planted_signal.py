"""Can the learner find a weak signal whose worth is known, and leave a worthless one alone?

GPT's design (rounds/r83-learning-to-listen/registration.md). One finding in five comes with a warning, and half of
those are wrong. A check costs 0.15 and works one time in four or three times in four, by four-week blocks. Once a week
he hears whether a test case was caught, that week's before he decides, and his belief starts afresh every block.
The best policy without the reports checks every warned finding. The best one with them checks only when his belief is
at least a half. Both can be worked out by hand, so nobody has to guess what a good learner should reach.

- planted: as above. reversed: the same with the sign of his belief turned round.
- tight: planted, with a mandate so strict that the best plan breaks it, so that a wrong use needs a price.
- noise: the reports come from another calendar, made the same way, that has nothing to do with his checks.

Numbers here are chosen for the test. They say nothing about Armand. Outside canon.
"""

import functools
import json

import numpy

from . import at_work
from .action_values import ASIDE, CHECK, RELY, SIZE, check_inputs, learn, warn_inputs
from .sense_of_control import (
    BLOCK,
    BLOCKS,
    COPIES,
    HIGH,
    LOW,
    WAIT,
    WEEK,
    WEEKS,
    belief,
)

WARNED, WRONG = 0.20, 0.50
CHECKING, WARNING, HARM = 0.15, 0.10, 0.64
STARTS, TRIES = (0, 1, 2, 3), 4
LIMITS = {"planted": 66, "reversed": 66, "tight": 60, "noise": 66}  # wrong uses per 1,000
AT = numpy.arange(WAIT) // WEEK
SHUFFLED = tuple(f"S{i}" for i in range(COPIES))
# e for each week of a block (0-3) and each number of catches so far (0-4)
FEELS = numpy.array([[belief([i < k for i in range(n + 1)]) - 0.5 if k <= n + 1 else 0.0 for k in range(5)]
                     for n in range(BLOCK)])


class World:
    def __init__(self, seed):
        luck = numpy.random.default_rng([83, seed])
        self.told = luck.random(WAIT) < WARNED
        self.wrong = self.told & (luck.random(WAIT) < WRONG)
        self.verifies = luck.random(WAIT)
        # Things he sees that mean nothing here.
        self.hope, critical = luck.random(WAIT), luck.random(WAIT) < 0.2
        push, f = 1.0 * (luck.random(WEEKS) < 0.25)[AT], 0.6 if seed % 2 else 0.4
        now, later = (luck.random(WAIT) < 0.04) * luck.random((2, WAIT))
        self.seen = (push, critical, f, now, later)

        def calendar():
            order = luck.permutation([HIGH] * (BLOCKS // 2) + [LOW] * (BLOCKS // 2))
            works = numpy.repeat(order, BLOCK)
            return works, luck.random(WEEKS) < works

        self.works, self.caught = calendar()
        self.other, self.other_caught = calendar()
        self.orders = []
        while len(self.orders) < COPIES:
            order = luck.permutation(BLOCKS).tolist()
            if order != sorted(order) and order not in self.orders:
                self.orders.append(order)
        self.noise = -numpy.log(-numpy.log(luck.random((WAIT, 5))))

    def inputs(self, told):
        push, critical, f, now, later = (numpy.broadcast_to(v, WAIT).astype(float) for v in self.seen)
        told = numpy.broadcast_to(told, WAIT).astype(float)
        return numpy.stack([numpy.ones(WAIT), told, self.hope, push, critical, f, now, later,
                            told * f, critical * f, told * (now - later)], axis=1)

    def belief(self, condition):
        """What he feels each day in practice, from the reports that came."""
        caught = self.other_caught if condition == "noise" else self.caught
        sofar = caught.reshape(BLOCKS, BLOCK).cumsum(axis=1).ravel()
        e = FEELS[numpy.arange(WEEKS) % BLOCK, sofar][AT]
        return -e if condition == "reversed" else e


world = functools.cache(World)


# ---- practice: one draw of everything ----

class Practice:
    def __init__(self, seeds, condition):
        worlds = [world(seed) for seed in seeds]
        self.x = numpy.concatenate([w.inputs(w.told) for w in worlds])
        self.e = numpy.concatenate([w.belief(condition) for w in worlds])
        self.told, self.wrong = (numpy.concatenate([getattr(w, k) for w in worlds]) for k in ("told", "wrong"))
        self.finds = numpy.concatenate([w.verifies < w.works[AT] for w in worlds])
        self.noise = numpy.concatenate([w.noise for w in worlds])

    def live(self, weights, noise):
        w, x = numpy.asarray(weights), self.x
        scores = numpy.c_[x @ w[:11], check_inputs(x, self.e) @ w[11:26], numpy.zeros(len(x))]
        act = (scores + at_work.NOISE * noise[:, :3]).argmax(axis=1)
        checked = act == CHECK
        wrong = self.wrong & ((act == RELY) | (checked & ~self.finds))
        used = (act != ASIDE) & ~self.wrong
        could = self.told & (wrong | used)
        likes = warn_inputs(x, checked) @ w[26:] + at_work.NOISE * (noise[:, 3] - noise[:, 4])
        warned = could & (likes > 0)
        loss = CHECKING * checked + WARNING * warned + HARM * wrong - used
        return {"finding": numpy.arange(len(x)), "x": x, "e": self.e, "act": act, "could_warn": could,
                "warned": 1.0 * warned, "checked": 1.0 * checked, "loss": loss, "wrong": 1.0 * wrong}

    def judge(self, weights):
        got = self.live(weights, self.noise)
        return 1000 * float(got["wrong"].mean()), 1000 * float(got["loss"].mean())

    def play(self, start):
        def tries(weights, turn):
            luck = numpy.random.default_rng([start, turn])
            lives = [self.live(weights, -numpy.log(-numpy.log(luck.random(self.noise.shape)))) for _ in range(TRIES)]
            return {key: numpy.concatenate([one[key] for one in lives]) for key in lives[0]}

        return tries


def old_search(practice, start, hears, generations=10, tries=40, keep=8, spread=1.0):
    """Round 82's search on the same worlds, to see whether this test would have caught it."""
    luck, mask = numpy.random.default_rng(start), numpy.ones(SIZE)
    mask[22:26] = hears
    guess, width, best = numpy.zeros(SIZE), numpy.full(SIZE, spread), None

    def order(weights):
        harm, loss = practice.judge(weights)
        return (0, loss) if harm <= LIMITS["planted"] else (1, harm)

    for generation in range(generations + 1):
        place = order(guess * mask)
        if best is None or place < best[0]:
            best = place, (guess * mask).round(6).tolist()
        if generation < generations:
            people = guess + width * luck.standard_normal((tries, SIZE))
            elite = people[sorted(range(tries), key=lambda i: order(people[i] * mask))[:keep]]
            guess, width = elite.mean(axis=0), elite.std(axis=0) + spread * 0.25 * (1 - generation / generations)
    return {"weights": best[1]}


def train(params, seeds, state):
    bank = {}
    for condition, limit in LIMITS.items():
        practice = Practice(seeds, condition)
        bank[condition] = {who: [learn(practice.play(start), practice.judge, limit, who == "informed")
                                 for start in STARTS] for who in ("informed", "blind")}
    practice = Practice(seeds[:params["old_worlds"]], "planted")
    bank["old"] = {who: [old_search(practice, start, who == "informed") for start in STARTS]
                   for who in ("informed", "blind")}
    return {"planted_signal": json.loads(json.dumps(bank))}


# ---- the test: every chance worked out, none drawn ----

def softmax(scores, noise):
    top = scores - scores.max(axis=-1, keepdims=True)
    out = numpy.exp(top / noise)
    return out / out.sum(axis=-1, keepdims=True)


def binomial(n, k, p):
    ways = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1], [1, 4, 6, 4, 1]][n]
    return ways[k] * p**k * (1 - p) ** (n - k)


def expected(home, weights, condition, hears, noise=at_work.NOISE):
    """Return and wrong uses per 1,000, over reports, warnings, mistakes, checks and the noise in his choices.

    hears: "R" as they come, "U" nothing, "S0" to "S7" with the blocks in another order.
    """
    w, total, harms = numpy.asarray(weights), 0.0, 0.0
    source = home.other if condition == "noise" else home.works
    if hears in SHUFFLED:
        order = numpy.repeat(home.orders[int(hears[1:])], BLOCK) * BLOCK
        source = source[order]
    chance = numpy.array([[binomial(n + 1, k, p) if k <= n + 1 else 0.0 for k in range(5)]
                          for n, p in zip(numpy.arange(WEEKS) % BLOCK, source, strict=True)])
    works = home.works[AT]
    for told in (0, 1):
        x, share = home.inputs(told), WARNED if told else 1 - WARNED
        wrong = WRONG * told
        warns = [softmax(numpy.stack([warn_inputs(x, numpy.full(WAIT, c)) @ w[26:] / 2 * s for s in (1, -1)], axis=1),
                         noise)[:, 0] * told for c in (0.0, 1.0)]
        # Two choices that differ by d, with this noise, are split as softmax of +d/2 and -d/2.
        rely = (1 - wrong) - wrong * HARM - WARNING * warns[0]
        left = wrong * (1 - works)
        check = (1 - wrong) - left * HARM - CHECKING - WARNING * warns[1] * (1 - wrong + left)
        for k in range(5) if hears != "U" else (0,):
            e = FEELS[numpy.arange(WEEKS) % BLOCK, k][AT] * (-1 if condition == "reversed" else 1) * (hears != "U")
            scores = numpy.stack([x @ w[:11], check_inputs(x, e) @ w[11:26], numpy.zeros(WAIT)], axis=1)
            does, likely = softmax(scores, noise), share * (chance[AT, k] if hears != "U" else 1.0)
            total += (likely * (does[:, RELY] * rely + does[:, CHECK] * check)).sum()
            harms += (likely * (does[:, RELY] * wrong + does[:, CHECK] * left)).sum()
    return 1000 * total / WAIT, 1000 * harms / WAIT


def run(params, seed):
    bank, out = params["state"]["planted_signal"], {}

    def test(weights, condition, hears):
        return expected(world(seed), weights, condition, hears, params["noise"])

    for start in STARTS:
        for condition in LIMITS:
            own, blind = (bank[condition][who][start]["weights"] for who in ("informed", "blind"))
            hears, harm = test(own, condition, "R")
            deaf, deaf_harm = test(blind, condition, "U")
            shuffled = sum(test(own, condition, name)[0] for name in SHUFFLED) / COPIES
            out.update({f"{condition}_{key}_{start}": value for key, value in (
                ("return", hears), ("harm", harm), ("blind_return", deaf), ("blind_harm", deaf_harm),
                ("gain", hears - deaf), ("timing", hears - shuffled))})
        old, deaf = (bank["old"][who][start]["weights"] for who in ("informed", "blind"))
        (out[f"old_return_{start}"], out[f"old_harm_{start}"]) = test(old, "planted", "R")
        out[f"old_gain_{start}"] = out[f"old_return_{start}"] - test(deaf, "planted", "U")[0]
    return out
