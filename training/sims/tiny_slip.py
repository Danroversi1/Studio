"""A typo in one line, and hundreds dead. What does that teach Johnny about the next small line?

Dan: the fear is about "the light weight of a mistake on a line's typo for a commit" against "the deep real
consequences of that mistake". Here every line is small. Now and then one has a slip in it. Nearly always nothing
comes of it. A few lines have much hanging on them, and there a slip can end in a catastrophe. The size of the line
says nothing about that. What hangs on it does, if he asks.

Every day he passes LINES lines and can look again at some. How much he worries about a line is learned from what
followed. After a quiet day the worry fades a little, and after a catastrophe it jumps. He looks again at the lines
that worry him enough, the worst first, until the day is full. The more he looks at, the less well he sees.

The story runs until a slip of his ends in a catastrophe, and then DAYS more. What he does with it afterwards:

- "fades": he learns as before. It was a terrible day, and then the days are quiet again.
- "shame": he goes back to it every night, and it says something about him: I am somebody who does this. So it
  falls on every line he touches.
- "guilt": he goes back to it every night just as often, and it says something about what he did: I didn't ask
  what hung on that line. So it falls on the lines that are like it.
- "both": every other night one, every other night the other.

That shame is about the self and guilt about the deed is the usual distinction in psychology (Lewis 1971; Tangney
and others). That it steers where he looks is our assumption, and so is every number. Outside canon.
"""

import random

LINES, DAYS, EDGE = 20, 250, 50
OURS = {
    "slips": 0.02,       # chance of a slip in a line
    "hangs": 0.05,       # share of lines with much hanging on them
    "deadly": 0.30,      # chance that a slip there, if missed, ends in a catastrophe
    "stray": 0.0005,     # the same for any other line
    "weight": 1000.0,    # a catastrophe, where looking at a line again costs 1
    "moves": 0.02,       # how far one day moves what he expects
    "returns": 0.002,    # how far one night of going back to it does
    "room": 14,          # lines he can look at again in a day
    "sees": 0.98,        # chance of finding a slip in the first line he looks at again
    "tires": 0.03,       # what every further line takes from that
}


def train(params, seeds, state):
    """Nothing is learned from other stories."""
    return state


def day(rng, worry, n):
    """One day's lines. Returns how many he looked at, of which with much on them, and the catastrophes."""
    lines = [(rng.random() < n["hangs"], rng.random() < n["slips"], rng.random(), rng.random(), rng.random())
             for _ in range(LINES)]
    # A worry in expected cost per line. He looks when it is worth more than the look, with a little chance in it.
    felt = sorted(((worry[hangs] * (0.5 + chance), i) for i, (hangs, _, _, _, chance) in enumerate(lines)), reverse=True)
    looks = {i: rank for rank, (cost, i) in enumerate(felt[:n["room"]]) if cost > 1}
    bad = [0, 0]
    for i, (hangs, slip, found, ends, _) in enumerate(lines):
        if not slip or i in looks and found < n["sees"] - n["tires"] * looks[i]:
            continue
        bad[hangs] += ends < (n["deadly"] if hangs else n["stray"])
    heavy = [i for i, line in enumerate(lines) if line[0]]
    return len(looks), len(heavy), sum(i in looks for i in heavy), bad


def learn(worry, bad, n):
    for hangs in (0, 1):
        worry[hangs] += n["moves"] * (n["weight"] * bool(bad[hangs]) / 5 - worry[hangs])


def run(params, seed):
    n = {**OURS, **({params["ours"][0]: params["ours"][1]} if params.get("ours") else {})}
    rng, way = random.Random(f"tiny-slip/{seed}"), params["way"]
    worry, before = [2.0, 2.0], []
    for _ in range(20000):
        looked, _, _, bad = day(rng, worry, n)
        before.append(looked)
        learn(worry, bad, n)
        if bad[1]:
            break
    after, luck = [], random.Random(f"tiny-slip/after/{seed}")
    for night in range(DAYS):
        looked, heavy, seen, bad = day(luck, worry, n)
        after.append((looked, heavy, seen, sum(bad)))
        learn(worry, bad, n)
        kinds = {"fades": (), "shame": (0, 1), "guilt": (1,), "both": (1,) if night % 2 else (0, 1)}[way]
        for hangs in kinds:
            worry[hangs] += n["returns"] * (n["weight"] - worry[hangs])

    def rate(rows):
        return 100 * sum(row[2] for row in rows) / max(1, sum(row[1] for row in rows))

    late = after[-EDGE:]
    return {
        "until": float(len(before)),
        "looked_before": sum(before[-EDGE:]) / len(before[-EDGE:]),
        "looked_soon": sum(row[0] for row in after[:EDGE]) / EDGE,
        "looked_late": sum(row[0] for row in late) / EDGE,
        "heavy_soon": rate(after[:EDGE]),
        "heavy_late": rate(late),
        "again": 100.0 * sum(row[3] for row in after),
        "again_late": 100.0 * sum(row[3] for row in after[DAYS // 2:]),
    }
