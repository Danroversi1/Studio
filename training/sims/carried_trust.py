"""Does trust that lasts from one day to the next change what Johnny learns to promise?

Written fresh for this loop. It is not the ChatGPT simulator from rounds 8 to 24, so its
numbers cannot be compared with those rounds.

Each morning Johnny says "promise", "maybe" or "no" about the evening. Marie then either
counts on it or makes her own plans. In the evening work may surge, and Johnny comes home
or stays. Johnny learns by trial and error (tabular Q-learning) and never sees Marie's
trust, only whether she has been counting on him lately. Marie's trust is her running
estimate that he keeps his word.

Authored assumptions: every number in WORLD, PAY and the arm settings. Nothing here is
fitted to real couples. There is no guilt term: if Johnny keeps his word, it is because
of what follows from breaking it.
"""

import math
import random
from collections import deque

PROMISE, MAYBE, NO = 0, 1, 2
WORLD = {"stay_same": 0.85, "surge_busy": 0.6, "surge_quiet": 0.15}
PAY = {
    "together_counted_on": 1.0, "together_otherwise": 0.3,
    "work_surge": 2.0, "work_quiet": 0.3, "care_for_marie": 0.3,
    "marie_kept": 1.0, "marie_let_down": -0.8, "marie_own_plans": 0.3, "marie_surprise": 0.1,
}
START_TRUST = 0.6
CHOICE_NOISE = 0.15


class Marie:
    def __init__(self, arm):
        self.arm = arm
        self.new_season()

    def new_season(self):
        self.trust = START_TRUST  # belief that a promise is kept
        self.hope = START_TRUST  # belief that a "maybe" turns into an evening

    def morning(self):
        if not self.arm["carry"]:
            self.new_season()

    def counts_on(self, said, draw):
        if said == NO:
            return False
        belief = self.trust if said == PROMISE else self.hope
        gain = belief * PAY["marie_kept"] + (1 - belief) * PAY["marie_let_down"]
        safe = PAY["marie_own_plans"] + belief * PAY["marie_surprise"]
        return draw < 1 / (1 + math.exp(-(gain - safe) / CHOICE_NOISE))

    def evening(self, said, came):
        if said == PROMISE:
            rate = self.arm["kept_rate"] if came else self.arm["broken_rate"]
            self.trust += rate * (came - self.trust)
        elif said == MAYBE:
            self.hope += self.arm["kept_rate"] * (came - self.hope)


class Johnny:
    """Q-learning over what he can observe."""

    def __init__(self, foresight, rng):
        self.q, self.foresight, self.rng = {}, foresight, rng

    def values(self, state, n):
        return self.q.setdefault(state, [0.0] * n)

    def choose(self, state, n, explore):
        values = self.values(state, n)
        if self.rng.random() < explore:
            return self.rng.randrange(n)
        return values.index(max(values))

    def learn(self, state, action, reward, next_state, next_n, rate, discount):
        future = max(self.values(next_state, next_n)) if next_state is not None else 0.0
        values = self.q[state]
        values[action] += rate * (reward + discount * future - values[action])


def season(johnny, marie, days, world, noise, explore, rate, tally=None):
    marie.new_season()
    recent = deque([1, 1, 0], maxlen=3)  # did she count on him, last three offers
    busy = world.random() < 0.5
    pending = None
    for _ in range(days):
        marie.morning()
        if world.random() > WORLD["stay_same"]:
            busy = not busy
        surge = world.random() < WORLD["surge_busy" if busy else "surge_quiet"]
        dawn = ("morning", busy, sum(recent))
        said = johnny.choose(dawn, 3, explore)
        if pending and rate:
            johnny.learn(*pending, dawn, 3, rate, johnny.foresight)
        counted = marie.counts_on(said, noise.random())
        if said != NO:
            recent.append(int(counted))
        dusk = ("evening", busy, surge, said, counted, sum(recent))
        came = johnny.choose(dusk, 2, explore) == 1
        if rate:
            # Within a day he always sees the evening coming; foresight is about later days.
            johnny.learn(dawn, said, 0.0, dusk, 2, rate, 1.0)

        if counted:
            hers = PAY["marie_kept"] if came else PAY["marie_let_down"]
        else:
            hers = PAY["marie_own_plans"] + (PAY["marie_surprise"] if came else 0.0)
        if came:
            his = PAY["together_counted_on" if counted else "together_otherwise"]
        else:
            his = PAY["work_surge" if surge else "work_quiet"]
        pending = (dusk, int(came), his + PAY["care_for_marie"] * hers)
        marie.evening(said, came)
        if tally is not None:
            tally["days"] += 1
            tally["promises"] += said == PROMISE
            tally["maybes"] += said == MAYBE
            tally["broken"] += said == PROMISE and not came
            tally["shared"] += counted and came
            tally["let_down"] += counted and not came
            tally["marie"] += hers
            tally["johnny"] += pending[2]
    if rate:
        johnny.learn(*pending, None, 0, rate, johnny.foresight)


def forgiveness(arm, noise, repeats=200):
    """After a warm or a mixed month, he breaks one promise and then keeps fourteen.

    Returns how much more often she counts on him in those fourteen days after the warm
    month. This tests Marie's rule, not anything Johnny learned.
    """
    share = {}
    draws = [[noise.random() for _ in range(14)] for _ in range(repeats)]
    for label, month in (("warm", [1] * 30), ("mixed", [1, 0] * 15)):
        hits = 0
        for row in draws:
            marie = Marie(arm)
            for came in month + [0]:
                marie.morning()
                marie.evening(PROMISE, came)
            for draw in row:
                marie.morning()
                hits += marie.counts_on(PROMISE, draw)
                marie.evening(PROMISE, 1)
        share[label] = hits / (repeats * 14)
    return share["warm"] - share["mixed"]


def run(params, seed):
    # Separate streams, so every arm meets the same workload and the same noise.
    def stream(name):
        return random.Random(f"carried-trust/{seed}/{name}")

    johnny = Johnny(params["foresight"], stream("explore"))
    marie = Marie(params)
    world, noise = stream("train-world"), stream("train-noise")
    n = params["train_seasons"]
    for i in range(n):
        left = 1 - i / n
        season(johnny, marie, params["days"], world, noise, explore=0.02 + 0.28 * left, rate=0.02 + 0.13 * left)

    tally = dict.fromkeys(("days", "promises", "maybes", "broken", "shared", "let_down", "marie", "johnny"), 0)
    world, noise = stream("test-world"), stream("test-noise")
    for _ in range(params["test_seasons"]):
        season(johnny, marie, params["days"], world, noise, explore=0.0, rate=0.0, tally=tally)
    per_100 = {f"{k}_per_100_days": 100 * tally[k] / tally["days"] for k in tally if k != "days"}
    return {**per_100, "forgiveness_gap": forgiveness(params, stream("probe"))}
