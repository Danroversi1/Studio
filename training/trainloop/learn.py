"""Policy search for any simulator here: the cross-entropy method, with the luck held equal.

    weights, curve = search(score, size, practice, check, seed=0, workers=4)

score(weights, story) says how well it went and must be deterministic. Each generation draws candidates around
the current guess, plays every one of them through the same stories, and moves the guess towards the best few.
The guess is also played through the check stories after every generation. The best guess on those is returned,
and the curve is its history. Neither set of stories may be scored by a round. checkpoint.py refuses that when
they are the round's training seeds.

The method needs no gradient. That suits a simulator that is full of yes and no.
"""

import os
from concurrent.futures import ProcessPoolExecutor

import numpy

_score = None


def _start(score):
    global _score
    _score = score


def _mean(job):
    weights, stories = job
    return sum(_score(weights, story) for story in stories) / len(stories)


def search(score, size, practice, check, seed=0, generations=14, tries=64, keep=8, batch=96, spread=2.0, workers=None):
    rng = numpy.random.default_rng(seed)
    guess, width = numpy.zeros(size), numpy.full(size, spread)
    practice, curve, best = list(practice), [], None
    with ProcessPoolExecutor(workers or os.cpu_count(), initializer=_start, initargs=(score,)) as pool:
        for generation in range(generations + 1):
            value = _over(pool, guess.tolist(), check)
            curve.append(value)
            if best is None or value > best[0]:
                best = value, guess.tolist()
            if generation == generations:
                break
            people = guess + width * rng.standard_normal((tries, size))
            stories = [practice[i] for i in rng.choice(len(practice), min(batch, len(practice)), replace=False)]
            values = list(pool.map(_mean, [(p.tolist(), stories) for p in people], chunksize=4))
            elite = people[numpy.argsort(values, kind="stable")[-keep:]]
            guess = elite.mean(axis=0)
            # A little spread is always added, less each time, so the search doesn't settle too soon.
            width = elite.std(axis=0) + spread * 0.25 * (1 - generation / generations)
    return [round(w, 6) for w in best[1]], [round(v, 6) for v in curve]


def _over(pool, weights, stories):
    parts = [stories[i::8] for i in range(8) if stories[i::8]]
    means = pool.map(_mean, [(weights, part) for part in parts])
    return sum(mean * len(part) for mean, part in zip(means, parts, strict=True)) / len(stories)
