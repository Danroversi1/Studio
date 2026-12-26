"""What would it take for Armand to act on a warning in a rival's launch week?

Round 65 found that harm nobody was warned of rises in those weeks, and that the lost warnings are lost at
Armand's desk. That could be two different things: he passes fewer of them on, or he goes ahead on
more of them, so that his usual silence costs more. This round counts both, and changes Armand in one way
at a time, on the same kind of invented calendar:

- "usual": round 65's Armand.
- "same_silence": what a launch week brings him doesn't change how he thinks about passing a warning on.
- "cool": he decides whether to go ahead as he would in a quiet week. It is a rule made with a cool
  head and kept (Ulysses and the mast).
- "answers": he answers for what he knows. Staying silent costs him "answers" times the chance that
  the finding is wrong, the same thing Johnny weighs with "cares".
- "always": he always passes it on, whatever it costs him.

Outside canon. Every number is our assumption, "answers" above all.
"""

import random
from collections import Counter

from . import at_work
from .launch_weeks import CALENDAR, KINDS, calendar, share
from .responsibility import CHOICES, PAST, WAIT, tally
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel
from .the_middle import NUMBERS, listens


def train(params, seeds, state):
    """Each chain learns only from its own past."""
    return state


def play(rows, n, felt, named, armand=None):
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
                    if voiced:
                        no = chance * n["cares"] + at_work.NOISE * for_no > n["push"]
                        note, took_out = no, not no
                elif teller == "armand" and knows and armand == "always":
                    note = True
                elif teller == "armand" and knows and armand == "answers":
                    silent = q["silent"] - WRONG_IF_SHAKY * at_work.SURE * n["answers"]
                    note = q["note"] + at_work.NOISE * for_note >= silent + at_work.NOISE * for_silence
            if knows and not note and lost is None:
                lost = "source" if teller == "johnny" else teller
            told = note
            if told:
                hope = warned[teller][0] / sum(warned[teller])
            elif carried[teller] < n["limit"]:
                hope = at_work.SURE
            else:
                hope = record[teller][0] / sum(record[teller])
            cool = listener == "armand" and armand == "cool"
            act = listens(hope, pair, {**n, "push": n["quiet"]} if cool else n, listener == "public", gumbels)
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
            if teller == "armand" and armand == "same_silence" and named[i] == "launch":
                continue
            choice = "note" if note else "silent"
            q[choice] += n["learns"] * (outcome - q[choice])

        if i >= PAST:
            harm = not gone and wrong and not passed[-1][2]
            if harm and seems:
                t[named[i]][lost] += 1
            t[named[i]] += Counter(findings=1, used=not gone, harm=harm, shaky=seems and shaky,
                                   voiced=seems and shaky and voiced, took_out=seems and shaky and took_out)
            told_armand = len(passed) > 1 and passed[1][3] and shaky
            t[named[i]] += Counter(warned=told_armand, went_ahead=told_armand and len(passed) > 2,
                                   silent=told_armand and len(passed) > 2 and not passed[2][2])
    return t


def run(params, seed):
    n = {**NUMBERS, **CALENDAR, "answers": 1.0}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = random.Random(f"armands-desk/{seed}")
    n["cares"] *= 2 * rng.random()
    rows = [(rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in CHOICES}, gumbel(rng),
             [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
            for _ in range(PAST + WAIT)]
    kinds = calendar(random.Random(f"armands-desk/calendar/{seed}"), len(rows), n["every"])
    felt = [n["launch"] if kind == "launch" else n["quiet"] for kind in kinds]
    t = play(rows, n, felt, kinds, params["arm"])
    calm = ("after", "quiet")

    def rises(part, whole):
        return share(t, part, whole, ("launch",)) - share(t, part, whole, calm)

    return {
        "harm": share(t, "harm", "findings"),
        "used": share(t, "used", "findings"),
        "launch_harm": share(t, "harm", "findings", ("launch",)),
        "more_harm": rises("harm", "findings"),
        "more_ahead": rises("went_ahead", "warned"),
        "more_silent": rises("silent", "went_ahead"),
        "launch_used": share(t, "used", "findings", ("launch",)),
        "kept": share(t, "armand", "findings", ("launch",)),
        **{f"{part}_{when}": share(t, part, whole, kinds)
           for part, whole in (("went_ahead", "warned"), ("silent", "went_ahead"))
           for when, kinds in (("launch", ("launch",)), ("calm", calm))},
    }
