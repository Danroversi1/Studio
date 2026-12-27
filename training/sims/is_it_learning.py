"""Is this reinforcement learning? The same Armand is trained with his reward, with a scrambled one, and with another.

He starts out knowing nothing: every weight of his policy is zero. Round 69's lab (lab_env.py) is his world. In every
finding he sees whether he was warned, how hard today pushes and how far Jacques has been right (the state). He goes
ahead, checks or stops, and then warns the public or doesn't (the action). What he does changes what Jacques and Johnny
learn, and with it what reaches him later. At the end of a story he has a score (the return): findings used, less the
price of every check, every warning and every harm nobody was warned of. Policies that score higher are kept
and varied (the update, trainloop/learn.py's method). Nobody tells him which action is right.

Three trainings differ in the reward alone, each run RUNS times with its own luck:

- "real": harms count, PRICE each.
- "scrambled": the same scores, handed to the wrong policies. Nothing can be learned from them.
- "careless": harms cost him nothing.

"step" says after how many updates he is looked at, from 0 to STEPS. Scored on stories he never practised on.

The second kind of learning goes on inside every story: Johnny and Jacques have a value for warning and one for keeping
silent, and each outcome moves the value of what they did a little towards it. "learns" = 0 switches that off. Here
Armand follows the usual rules. "drift" is how much more often a warning reaches Armand in the last third of
the story than in the first. Outside canon.
"""

from concurrent.futures import ProcessPoolExecutor

import numpy

from .armand_learns import LATE, SIZE, Armand, Practice, Story, pays, share
from .lab_env import Lab

PRICE, RUNS, STEPS, TRIES, KEEP, BATCH, SPREAD = 60.0, 4, 10, 40, 6, 96, 2.0
REWARDS = {"real": PRICE, "scrambled": PRICE, "careless": 0.0}
_stories = []


def _load(stories):
    _stories[:] = stories


def _score(job):
    weights, price, picked = job
    practice = Practice(price)
    return sum(practice(weights, _stories[i]) for i in picked) / len(picked)


def learns(pool, reward, luck, count):
    """The policy after every update, the first one before any."""
    rng = numpy.random.default_rng([luck, 76])
    guess, width, steps = numpy.zeros(SIZE), numpy.full(SIZE, SPREAD), []
    for step in range(STEPS + 1):
        steps.append([round(w, 6) for w in guess.tolist()])
        if step == STEPS:
            return steps
        people = guess + width * rng.standard_normal((TRIES, SIZE))
        picked = rng.choice(count, BATCH, replace=False).tolist()
        values = numpy.array(list(pool.map(_score, [(p.tolist(), REWARDS[reward], picked) for p in people], chunksize=4)))
        if reward == "scrambled":
            values = rng.permutation(values)
        elite = people[numpy.argsort(values, kind="stable")[-KEEP:]]
        guess, width = elite.mean(axis=0), elite.std(axis=0) + SPREAD * 0.25 * (1 - step / STEPS)


def train(params, seeds, state):
    with ProcessPoolExecutor() as pool:
        stories = list(pool.map(Story, seeds, chunksize=8))
    with ProcessPoolExecutor(initializer=_load, initargs=(stories,)) as pool:
        learned = {reward: [learns(pool, reward, luck, len(stories)) for luck in range(RUNS)] for reward in REWARDS}
    return {**state, "is_it_learning": learned}


def inside(story, changed):
    """One story with the usual rules, and the values Jacques ended up with."""
    lab = Lab({**story.n, **changed})
    days = [lab.finding(row, 1.0) for row in story.rows]
    third = len(days) // 3
    first, last = share(days[:third], "warned"), share(days[-third:], "warned")
    return {"first": first, "last": last, "drift": last - first,
            "silence_pays": lab.learned["jacques"]["silent"] - lab.learned["jacques"]["note"]}


def run(params, seed):
    story = Story(seed)
    if "reward" not in params:
        return inside(story, {name: params[name] for name in ("learns", "effort", "blame") if name in params})
    weights = params["state"]["is_it_learning"][params["reward"]][seed % RUNS][params["step"]]
    days = story.lived(Armand(weights))
    every = [got for _, _, got in days]
    return {"score": 100 * pays(days, params.get("price", PRICE), LATE), "harm": 10 * share(every, "harm"), "used": share(every, "used"),
            "checked": share(every, "checked"), "told": share(every, "told", "knew"),
            "knew": float(any(got["knew"] for got in every))}
