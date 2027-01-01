"""Johnny and Marie couples nobody has seen, made by the code that made the first 600.

Rounds 12 to 17 played each couple through 560 days, one round after another. Round 24 starts
from what is left at the end. The original scripts only replay couples 41000 to 41599, and
check each one against a saved tape. Here the same functions run for any couple number, and
tests/test_new_couples.py checks that the first 600 come out exactly as published.

Private files: private/round24 as before, and private/round12 with Orbit8/home/week.py,
Orbit8/home/policy.py, Orbit9/home/after_work.py and Orbit12/home/calls.py from Round-12 in
Emergence-Study-Scripts-and-Checksums.zip.

Rounds 27 to 30 then run on a new couple exactly as round 31 ran them on fresh years.
"""

import json
import random
import sys
from functools import lru_cache
from types import SimpleNamespace

from . import fresh_years, round24

PRIVATE = round24.HOME.parents[2]
FIRST = 42_600  # 41000 to 41599 are the first couples, and round 12 also used 42000 to 42599


@lru_cache(maxsize=1)
def code():
    """The original modules, imported unmodified."""
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(PRIVATE / "round12/Orbit12/home"), str(PRIVATE / "round24/Orbit17/home")]
    import calls
    import run17
    import roots17

    return SimpleNamespace(calls=calls, e=run17.e, study=run17.r.study, r15=run17.r, roots17=roots17,
                           r16=run17.R16, r17=run17)


def evening(e, w, needs, debt, recalled):
    """Who is home, by the rule rounds 14 to 17 share."""
    plans = tuple(e.plan(i, needs[i], recalled[i], "episode", w) for i in (0, 1))
    stay = w.work == "required" or (w.work == "optional" and plans[0][3] < w.cost + 0.11 * debt)
    leave = w.work == "optional" and not stay
    debt = round(max(0.0, debt - 0.60) + int(leave), 4)
    out = w.meet_friend or plans[1][3] < 0.44 + 0.28 * w.draw[1][4]
    return plans, debt, (not stay and not w.delay[0], not out and not w.delay[1])


def hungrier(e, needs):
    return tuple(min(0.24, round(n + 2 * r, 6)) for n, r in zip(needs, e.RATES))


def days_1_to_112(c, seed):
    """Rounds 12 and 13: phone calls in a busy season, then evenings together."""
    e = c.e
    histories, needs = e.archive(seed, json.loads(json.dumps(c.calls.history(seed, True, "full"))))
    debt = 0.0
    for w in e.calendar(seed):
        needs = hungrier(e, needs)
        recalled = tuple(e.retrieve(h, i, w, "episode") for i, h in enumerate(histories))
        o = e.decide(w, needs, debt, recalled, "episode")
        if o.shared:
            for i in (0, 1):
                histories[i].append(e.episode(w, o, i, f"episode-{seed}"))
        needs, debt = e.next_needs(needs, o), o.debt
    return histories, needs, debt


def days_113_to_224(c, seed, histories, needs, debt):
    """Round 14: each learns to read the other's words, face and returns."""
    e, study, branch = c.e, c.study, f"all-{seed}"
    minds = [study.minded(branch, i, h, ("all",)) for i, h in enumerate(histories)]
    for w, coins in study.calendar(seed):
        needs = hungrier(e, needs)
        recalled = tuple(e.retrieve(h, i, w, "episode") for i, h in enumerate(histories))
        plans, debt, home = evening(e, w, needs, debt, recalled)
        if not all(home):
            continue
        ordered = tuple(study.motion(plans[i], minds[i], "all") for i in (0, 1))
        result = study.act(w, recalled, home, needs, ordered)
        k, by, ref, _, _, _, ratings, levels, relief = result
        if k < 0:
            continue
        detail = study.fmt(w, result)["detail"]
        for i, mind in enumerate(minds):
            again = bool(by == 1 - i and mind.trials[k])
            signal = study.emit(branch, i, w.d, k, ratings[1 - i] == 1, again, coins[i])
            mind.receive(signal, w.d)
            mind.own(k, ratings[i] == 1)
            episode = e.Episode(branch, i, 1 - i, w.d, w.d, e.ACT[k], ratings[i], levels[i], detail, ref if k == 5 else 0)
            study.append_child(histories[i], episode, branch, i, w.d)
        needs = tuple(round(max(0.0, n - r), 6) for n, r in zip(needs, relief))
    return histories, needs, debt, tuple(tuple(m.forecast(k, "all") for k in range(len(e.ACT))) for m in minds)


def days_225_to_336(c, seed, earlier, needs, debt, priors):
    """Round 15: what mattered about an evening, and asking about it."""
    e, r, path = c.e, c.r15, f"{seed}/structured/ask"
    minds = [r.Learner(path, i, prior, "ask") for i, prior in enumerate(priors)]
    new, beta = [[], []], r.disposition(seed)
    for n in r.calendar(seed, earlier):
        w = n.w
        needs = hungrier(e, needs)
        recalled = tuple(r.recollect(n, i, h) for i, h in enumerate(new))
        base, debt, home = evening(e, w, needs, debt, recalled)
        if not all(home):
            continue
        result = r.event(n, recalled, needs, base, r.order(n, base, minds), beta, 1.0)
        if result is None:
            continue
        choice, ratings, levels, _, pieces, ref = result
        for i, mind in enumerate(minds):
            again = choice.by != i and any(x.actual.k == choice.k for x in mind.history.values())
            mind.accept(r.signal(path, i, w.d, choice, n.coins[i], ratings, pieces, again), w.d)
            new[i].append(e.Episode(path, i, 1 - i, w.d, w.d, e.ACT[choice.k], ratings[i], levels[i], r.sentence(choice), ref))
        needs = tuple(round(max(0.0, v - (0.135 if ratings[i] == 1 else 0)), 6) for i, v in enumerate(needs))
    return [earlier[i] + new[i] for i in (0, 1)], needs, debt, minds


def coins(stream, nights):
    coin = random.Random(stream).random
    return tuple(tuple(coin() for _ in range(6)) for _ in nights)


def days_337_to_448(c, seed, earlier, needs, debt, minds):
    """Round 16: what Marie says when an evening was mixed. The branch where she chooses freely."""
    nights, beta, closing = tuple(c.r16.calendar(seed, earlier)), c.r15.disposition(seed), []
    _, tape = c.r16.score(
        seed, (needs, debt, minds), "free", c.roots17._calendar(nights, closing),
        coins(16_980_000 + seed, nights), beta, tuple(c.r16.probes(900_000 + seed, beta, 1.0)))
    tail, needs, debt, pair, _ = closing
    return [earlier[i] + tail[i] for i in (0, 1)], needs, debt, pair, tape


def days_449_to_560(c, seed, histories, needs, debt, minds):
    """Round 17: old evenings recalled by both. The branch where each uses what the other showed."""
    root = f"{seed}/structured/ask/r16/free/r17/inherited"
    ledgers = [c.r17.start(seed, root, i, histories[i], m) for i, m in enumerate(minds)]
    nights = tuple(c.r17.calendar(seed, histories))
    return c.r17.score(seed, (needs, debt, minds, ledgers), nights, coins(17_188_366 + seed, nights),
                       c.r15.disposition(seed), "linked")[2]


def couple(seed):
    """What round 24 needs to know about a couple: the same four fields its own loader gives."""
    c = code()
    state = days_1_to_112(c, seed)
    state = days_113_to_224(c, seed, *state)
    state = days_225_to_336(c, seed, *state)
    *state, tape = days_337_to_448(c, seed, *state)
    events = days_449_to_560(c, seed, *state)
    mixed = [row for row in tape if row["shared"] and row["mixed"]]
    rate = (1 + sum(row["choice"] == "protect" for row in mixed)) / (2 + len(mixed))
    # Through JSON, because the original reads these from its saved tapes.
    return {"seed": seed, **json.loads(json.dumps({"observed": mixed, "events": events})), "rate": rate}


@lru_cache(maxsize=1)
def new_engine():
    policy, _, prior = fresh_years.ORIGINAL()

    class Rows:
        @lru_cache(maxsize=2)
        def __getitem__(self, seed):
            if seed < FIRST:
                raise ValueError(f"Couple {seed} has been used before")
            return couple(seed)

    return policy, Rows(), prior


def train(params, seeds, state):
    """Nothing is learned here. Everything they know comes from the first couples."""
    return state


def run(params, seed):
    before = fresh_years.fresh_engine
    fresh_years.fresh_engine = new_engine
    try:
        return fresh_years.run(params, seed)
    finally:
        fresh_years.fresh_engine = before
