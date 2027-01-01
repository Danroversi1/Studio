"""learn.search from several starting points, for problems where one search can settle on the wrong hill.

    weights, runs = search(score, size, practice, check, starts=4, ...)

Each search has its own random numbers. The winner is the one that does best on the check stories, and every run's
curve is returned, so that a round can show how often a single search would have missed it.
"""

from . import learn


def search(score, size, practice, check, starts=4, **settings):
    runs = []
    for seed in range(starts):
        weights, curve = learn.search(score, size, practice, check, seed=seed, **settings)
        runs.append({"weights": weights, "best": max(curve), "curve": curve})
    return max(runs, key=lambda run: run["best"])["weights"], runs
