"""Rivals launch in some weeks and not in others. Do warnings die in those weeks?

A dry run for joining the simulation to Studio's news and markets. No real launch, price or company is
used: every calendar here is invented. The chain is round 49's, with Dan's choice that Jacques asks and
Johnny deletes. One thing changes. The push on Jacques and Armand was the same every day, and here it
follows a calendar: "quiet" in most weeks and "launch" in one week out of "every". Each finding is one
day, and the average push over the whole time is round 49's.

What the push does, by arm:

- "weeks": it rises for the whole of each launch week.
- "days": the very same days' pushes, dealt out in random order. If the news matters only on average,
  this does as much harm as "weeks".
- "steady": the average, every day.

"saves" is round 49's "passes" (Jacques passes everything on) or "refuses" (Johnny won't take it out), and
one more: "tells", where Armand always says in public what he has been told.

"named" says which calendar the days are sorted by when we count. Sorting by "another" calendar that
nobody felt is the check on ourselves: it must show no difference between its weeks. If it does, the
counting is wrong, or luck is being read as news. The same check belongs on the real calendar later.

A day is "launch", "after" (the week after one, if quiet) or "quiet". Johnny isn't told about launches. He only
meets Jacques. Every number is our assumption.
"""

import random
from collections import Counter

from . import at_work
from .responsibility import CHOICES, PAST, WAIT, tally
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel
from .the_middle import NUMBERS, listens

WEEK = 7
KINDS = ("launch", "after", "quiet")
CALENDAR = {"launch": 5.0, "quiet": 1.0, "every": 4}


def train(params, seeds, state):
    """Each chain learns only from its own past."""
    return state


def calendar(rng, days, every):
    """What kind of day each one is. One week in "every" is a launch week, at random."""
    weeks = -(-days // WEEK)
    launch = set(rng.sample(range(weeks), round(weeks / every)))
    kinds = ["launch" if w in launch else "after" if w - 1 in launch else "quiet" for w in range(weeks)]
    return [kinds[day // WEEK] for day in range(days)]


def play(rows, n, felt, named, saves=None):
    record = {who: [2.0, 2.0] for who, _, _ in LINKS}
    warned = {who: [1.0, 1.0] for who, _, _ in LINKS}
    carried = dict.fromkeys(record, 0.0)
    learned = {who: {"note": 0.0, "silent": 0.0} for who in record}
    his = {seems: {"note": 0.0, "silent": 0.0 if seems else n["used"]} for seems in (0, 1)}
    t = {kind: Counter() for kind in KINDS}
    for i, (is_shaky, is_wrong, misread, for_choice, for_no, chain) in enumerate(rows):
        n["push"] = felt[i]
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        seems = shaky != (misread < n["misreads"])
        chance = WRONG_IF_SHAKY * (at_work.SURE if seems else 1 - at_work.SURE)
        worth = {"note": his[seems]["note"], "silent": his[seems]["silent"] - chance * n["cares"]}
        voiced = max(CHOICES[:2], key=lambda c: worth[c] + at_work.NOISE * for_choice[c]) == "note"

        knows, passed, gone, lost, took_out, unwelcome = seems, [], False, None, False, False
        for (teller, listener, pair), (gumbels, for_note, for_silence) in zip(LINKS, chain, strict=True):
            if teller == "johnny":
                note = voiced
            else:
                q = learned[teller]
                note = knows and q["note"] + at_work.NOISE * for_note >= q["silent"] + at_work.NOISE * for_silence
                if teller == "jacques" and knows and not note:
                    unwelcome = voiced
                    if saves == "passes":
                        note = True
                    elif voiced:
                        no = saves == "refuses" or chance * n["cares"] + at_work.NOISE * for_no > n["push"]
                        note, took_out = no, not no
                elif teller == "armand" and saves == "tells":
                    note = knows
            if knows and not note and lost is None:
                lost = "source" if teller == "johnny" else teller
            told = note or listener == "armand" and knows and (saves == "probes" or saves == "around" and voiced)
            if told:
                hope = warned[teller][0] / sum(warned[teller])
            elif carried[teller] < n["limit"]:
                hope = at_work.SURE
            else:
                hope = record[teller][0] / sum(record[teller])
            act = listens(hope, pair, n, listener == "public", gumbels)
            outcome = -n["effort"] if note else 0.0
            if act == "check":
                if told:
                    tally(warned[teller], not wrong)
                else:
                    if knows and shaky:
                        outcome -= n["blame"]
                    tally(record[teller], not shaky)
                    if not shaky:
                        carried[teller] *= n["eases"]
            gone = act == "aside" or act == "check" and wrong
            gain = n["used"] + (0.0 if teller == "johnny" else n["push"])
            passed.append((teller, knows, note, told, hope, act, outcome + (0.0 if gone else gain)))
            if gone:
                break
            knows = told or act == "check" and shaky

        for teller, knew, note, told, hope, act, outcome in passed:
            if not gone and act == "rely":
                tally(warned[teller] if told else record[teller], not wrong)
                if not told:
                    carried[teller] = carried[teller] + n["sensitivity"] * hope if wrong else carried[teller] * n["eases"]
            if not knew and teller != "johnny":
                continue
            if not gone and wrong and not note:
                outcome -= n["blame"]
            if teller == "johnny" and unwelcome:
                outcome -= n["unwelcome"]
            q = his[seems] if teller == "johnny" else learned[teller]
            choice = "note" if note else "silent"
            q[choice] += n["learns"] * (outcome - q[choice])

        if i >= PAST:
            harm = not gone and wrong and not passed[-1][2]
            if harm and seems:
                t[named[i]][lost] += 1
            t[named[i]] += Counter(findings=1, used=not gone, harm=harm, shaky=seems and shaky,
                                   voiced=seems and shaky and voiced, took_out=seems and shaky and took_out)
    return t


def share(t, part, whole, kinds=KINDS):
    return 100 * sum(t[k][part] for k in kinds) / max(1, sum(t[k][whole] for k in kinds))


def run(params, seed):
    n = {**NUMBERS, **CALENDAR}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = random.Random(f"launch-weeks/{seed}")
    n["cares"] *= 2 * rng.random()
    rows = [(rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in CHOICES}, gumbel(rng),
             [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
            for _ in range(PAST + WAIT)]
    real = calendar(random.Random(f"launch-weeks/calendar/{seed}"), len(rows), n["every"])
    other = calendar(random.Random(f"launch-weeks/another/{seed}"), len(rows), n["every"])
    felt = [n["launch"] if kind == "launch" else n["quiet"] for kind in real]
    if params["arm"] == "days":
        random.Random(f"launch-weeks/days/{seed}").shuffle(felt)
    elif params["arm"] == "steady":
        felt = [sum(felt) / len(felt)] * len(felt)
    t = play(rows, n, felt, other if params.get("named") == "another" else real, params.get("saves"))
    calm = ("after", "quiet")
    return {
        "harm": share(t, "harm", "findings"),
        "used": share(t, "used", "findings"),
        "took_out": share(t, "took_out", "shaky"),
        "voiced": share(t, "voiced", "shaky"),
        "more_taken_out": share(t, "took_out", "shaky", ("launch",)) - share(t, "took_out", "shaky", calm),
        "more_harm": share(t, "harm", "findings", ("launch",)) - share(t, "harm", "findings", calm),
        **{f"lost_{who}": share(t, who, "findings", ("launch",)) for who in ("source", "jacques", "armand")},
        "quieter_after": share(t, "voiced", "shaky", ("quiet",)) - share(t, "voiced", "shaky", ("after",)),
    }
