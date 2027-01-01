"""Johnny writes the warning. What becomes of it in the middle?

The chain of rounds 40 to 48 failed its check against eight real disasters (cases/README.md). It loses
nearly every warning at the source, and most real ones were lost by people who had been told. Two
things in it push the silence onto Johnny, and both change here:

- The pressure to deliver was the same for everybody. Here it rises with rank. Being used is worth
  "used" to Johnny and "push" more to Jacques and Armand, who answer for the release. The push also
  weighs on them as listeners: relying delivers for certain, a check only if the finding is right.
- Johnny gave no thought to what a mistake would do. Here he does: leaving a warning out costs him
  "cares" times the chance that the finding is wrong. That is far less than the crash weighs once it has
  happened, because he doesn't yet believe in it. People differ in this, so each story draws its own
  Johnny, anywhere from one who never thinks of it to one who cares twice as much as the middle one.

Speaking up also has a price it didn't have before: when Jacques doesn't want the warning, Johnny is made
to feel it ("unwelcome"), and he learns from that as from everything else. Fear of just this keeps many
people silent at work (Milliken et al. 2003, doi 10.1111/1467-6486.00387).

When Jacques knows of a warning and would rather not pass it on, he either buries it or, with "asks",
asks Johnny to take it out. Johnny weighs what he cares about against Jacques's push. If he refuses,
the warning goes up.

What could save it, one at a time:

- "passes": Jacques always passes on what he knows.
- "refuses": Johnny always refuses to take it out.
- "around": Johnny also tells Armand himself, and Armand then knows whatever Jacques says.
- "probes": Armand asks Jacques what was left out before he relies. Jacques answers truthfully if he knows.

Everything happens before the crash. Listeners, records, hurt and learning are round 44's. Every number
is our assumption.
"""

import random

from . import at_work
from .responsibility import CHOICES, PAST, WAIT, tally
from .responsibility import NUMBERS as WORK
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel

NUMBERS = {**WORK, "used": 1.0, "push": 2.0, "cares": 2.0, "unwelcome": 1.0}


def train(params, seeds, state):
    """Each chain learns only from its own past."""
    return state


def listens(hope, pair, n, public, gumbels):
    wrong = pair["wrong"] * n["wrong_times"] + n["sensitivity"] * hope
    push = 0.0 if public else n["push"]
    worth = {"rely": hope - (1 - hope) * wrong + push, "aside": 0.0}
    if not public:
        worth["check"] = hope - pair["check"] * n["check_times"] + push * hope
    return max(worth, key=lambda act: worth[act] + at_work.NOISE * gumbels[act])


def play(rows, n, asks=False, saves=None):
    record = {who: [2.0, 2.0] for who, _, _ in LINKS}
    warned = {who: [1.0, 1.0] for who, _, _ in LINKS}
    carried = dict.fromkeys(record, 0.0)
    learned = {who: {"note": 0.0, "silent": 0.0} for who in record}
    his = {seems: {"note": 0.0, "silent": 0.0 if seems else n["used"]} for seems in (0, 1)}
    t = dict.fromkeys(("used", "harm", "knew", "source", "jacques", "armand", "shaky", "voiced", "took_out"), 0)
    for i, (is_shaky, is_wrong, misread, for_choice, for_no, chain) in enumerate(rows):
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
                    elif asks and voiced:
                        no = saves == "refuses" or chance * n["cares"] + at_work.NOISE * for_no > n["push"]
                        note, took_out = no, not no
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
            t["used"] += not gone
            t["harm"] += harm
            t["shaky"] += seems and shaky
            t["voiced"] += seems and shaky and voiced
            t["took_out"] += seems and shaky and took_out
            if harm and seems:
                t["knew"] += 1
                t[lost] += 1
    per = 100 / WAIT
    return {
        "used": per * t["used"],
        "harm": per * t["harm"],
        "voiced": 100 * t["voiced"] / max(1, t["shaky"]),
        "took_out": 100 * t["took_out"] / max(1, t["shaky"]),
        **{f"lost_{who}": per * t[who] for who in ("source", "jacques", "armand")},
        # against the model of cases/: below zero when fewer than 0.58 of the lost warnings stop at the source
        "source_excess": per * (t["source"] - 0.58 * t["knew"]),
    }


def run(params, seed):
    n = {**NUMBERS, **params.get("numbers", {}), **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    rng = random.Random(f"the-middle/{seed}")
    n["cares"] *= 2 * rng.random()
    rows = [(rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in CHOICES}, gumbel(rng),
             [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
            for _ in range(PAST + WAIT)]
    return play(rows, n, params.get("asks", False), params.get("saves"))
