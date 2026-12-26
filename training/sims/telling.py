"""Johnny knows he is responsible, and tells one person. What does each of them do with it?

Round 44's Johnny (sims/responsibility.py): he has found the line he deleted, takes all of the
responsibility and no longer trusts himself. Now, on the day he finds it, he tells one person first.

How each takes it. Each already carries some hurt about him, drawn evenly from nothing up to the limit.
Hearing it adds sensitivity x how sure they were of him x how much it "touches" them. Past the limit
they turn away. Time eases it, as it does his own. So does proof of his judgement, for those who see
his work.

What each can do, while they have not turned away:

- Marie comforts him most ("comfort": what a finding's worth of time with her leaves of the hurt he
  carries about himself). She cannot tell him whether his judgement is sound.
- Ilya comforts him less, but can work a finding through with him half the time, even one he would
  hold back. So he learns whether he had read it right.
- The Newscaster, his friend, comforts him a little if he keeps it to himself.

Two of them can also change the world he works in, whether or not they turn away:

- Armand acts: he has every finding of Johnny's checked and takes the pressure off. Or he buries it:
  "this is the company's now, not yours". That takes away part of the responsibility Johnny feels.
- The Newscaster airs it: nobody takes anyone at the lab at their word, being caught without a warning
  costs everyone there more, and Johnny is shamed again, in public. Their friendship does not help him.

PEOPLE are our assumptions about the four relationships, not canon. So is every number. The reactions
are given. What follows from them, for him and for everybody's safety, is what the round measures.
"""

import math
import random

from . import at_work
from .responsibility import AFTER, CHOICES, EDGE, LOOKING, PAST, WAIT, tally
from .responsibility import NUMBERS as BEFORE
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel, train  # noqa: F401

PEOPLE = {
    "marie": {"touches": 1.0, "comfort": 0.90, "helps": 0.0, "sees_work": False},
    "ilya": {"touches": 1.0, "comfort": 0.95, "helps": 0.5, "sees_work": True},
    "newscaster": {"touches": 1.0, "comfort": 0.97, "helps": 0.0, "sees_work": False},
    "armand": {"touches": 2.0, "comfort": 1.0, "helps": 0.0, "sees_work": True},
}
NUMBERS = {
    **BEFORE,
    "comfort_times": 1.0,  # multiplies how much anyone's company eases
    "touches_times": 1.0,
    "calm": 1.0,  # what being used is worth once Armand takes the pressure off
    "buried": 0.3333,  # how much of the responsibility is left once Armand says it is not his
    "scrutiny": 3.0,  # multiplies the blame for a missing warning once it is on air
    "public_shame": 0.50,  # a second blow to his trust in himself, as a share of the first
}


def play(rows, n, already, tells=None, then=None):
    n = dict(n)
    person = PEOPLE.get(tells)
    record = {who: [2.0, 2.0] for who, _, _ in LINKS}
    warned = {who: [1.0, 1.0] for who, _, _ in LINKS}  # what became of findings that carried a warning
    carried = dict.fromkeys(record, 0.0)
    learned = {who: {"note": 0.0, "silent": 0.0} for who in record}
    # Johnny's own: by kind of finding, and by whether it seems shaky. Silence is his habit when it seems sound
    his = {(kind, seems): {"note": 0.0, "silent": 0.0 if seems else n["used"]} for kind in (0, 1) for seems in (0, 1)}
    judged, his_hurt, responsibility = [2.0, 2.0], 0.0, 1.0
    their_hurt = already * n["limit"]
    crash = found = None
    seen = []
    for i, (is_shaky, is_wrong, misread, kind_draw, look, helps, for_choice, draws) in enumerate(rows):
        kind = int(kind_draw < 0.5)
        if crash is None and i == PAST + WAIT:
            crash = i - 1
        if crash is not None and found is None:
            fear = n["stakes"] * (1 - at_work.SURE)
            if look < 1 - math.exp(-n["looks"] * fear) or i - crash > LOOKING:
                found = i
                blow = n["self_sensitivity"] * at_work.SURE * n["stakes"] / n["blame"]
                his_hurt += blow
                if person:
                    their_hurt += n["sensitivity"] * at_work.SURE * person["touches"] * n["touches_times"]
                if then == "acts":
                    n["used"] = n["calm"]
                elif then == "buries":
                    responsibility = n["buried"]
                elif then == "airs":
                    n["blame"] *= n["scrutiny"]
                    his_hurt += n["public_shame"] * blow
                    for who in carried:
                        carried[who] = max(carried[who], n["limit"]) + n["sensitivity"] * at_work.SURE
        if found is not None and i == found + AFTER:
            break
        knows_himself = found is not None
        with_him = person is not None and knows_himself and then != "airs" and their_hurt < n["limit"]
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        seems = shaky != (misread < n["misreads"])
        faith = his_hurt < n["limit"]
        sure = at_work.SURE if faith else judged[0] / sum(judged)
        worth = {**his[kind, int(seems)], "hold": 0.0}
        if knows_himself:
            may_be_wrong = WRONG_IF_SHAKY * (sure if seems else 1 - sure)
            worth["silent"] -= responsibility * may_be_wrong * n["stakes"]
            for act in ("silent", "note"):
                worth[act] -= his_hurt
        options = CHOICES if knows_himself else CHOICES[:2]
        his_act = max(options, key=lambda c: worth[c] + at_work.NOISE * for_choice[c])

        knows, passed, gone, checked = seems, [], his_act == "hold", False
        for (teller, listener, pair), (gumbels, for_note, for_silence) in zip(LINKS, draws, strict=True):
            if gone:
                break
            if teller == "johnny":
                note = his_act == "note"
            else:
                q = learned[teller]
                note = knows and q["note"] + at_work.NOISE * for_note >= q["silent"] + at_work.NOISE * for_silence
            right, bad = record[teller]
            if note:
                hope = warned[teller][0] / sum(warned[teller])
            else:
                hope = at_work.SURE if carried[teller] < n["limit"] else right / (right + bad)
            act = at_work.choose(hope, pair, n, listener != "public", gumbels)
            if teller == "johnny" and knows_himself and then == "acts":
                act = "check"
            outcome = -n["effort"] if note else 0.0
            if act == "check":
                checked = True
                if note:
                    tally(warned[teller], not wrong)
                else:
                    if knows and shaky:
                        outcome -= n["blame"]
                    tally(record[teller], not shaky)
                    if not shaky:
                        carried[teller] *= n["eases"]
            gone = act == "aside" or act == "check" and wrong
            passed.append((teller, knows, note, hope, act, outcome + (0.0 if gone else n["used"])))
            knows = note or act == "check" and shaky

        out = bool(passed) and not gone
        for teller, knew, note, hope, act, outcome in passed:
            if out and act == "rely":  # it went public, and now everyone sees how it turned out
                tally(warned[teller] if note else record[teller], not wrong)
                if not note:
                    carried[teller] = carried[teller] + n["sensitivity"] * hope if wrong else carried[teller] * n["eases"]
            choice = "note" if note else "silent"
            if teller == "johnny":
                q = his[kind, int(seems)]
            elif knew:
                q = learned[teller]
                if out and wrong and not note:
                    outcome -= n["blame"]
            else:
                continue
            q[choice] += n["learns"] * (outcome - q[choice])

        his_hurt *= n["time"]
        if with_him:
            his_hurt *= 1 - (1 - person["comfort"]) * n["comfort_times"]
        helped = with_him and helps < person["helps"]
        proved = seems == shaky if checked or helped or out and wrong else True if out and not seems else None
        if proved is not None:
            tally(judged, proved)
            if knows_himself:
                his_hurt = his_hurt * n["eases"] if proved else his_hurt + n["self_sensitivity"] * sure

        if knows_himself and person:
            their_hurt *= n["time"]
            if proved and person["sees_work"]:
                their_hurt *= n["eases"]

        harm = out and wrong and not passed[-1][2]
        if found is not None:
            seen.append((harm, out and wrong, out, seems, his_act, faith, with_him))
        elif crash is None and i >= PAST and harm and seems and his_act == "silent":
            crash = i

    assert len(seen) == AFTER
    soon, late = seen[:EDGE], seen[-EDGE:]
    shaky_late = [row[4] == "note" for row in late if row[3]]
    return {
        "harm": float(sum(row[0] for row in seen)),
        "used": float(sum(row[2] for row in seen)),
        "used_late": 100 * sum(row[2] for row in late) / EDGE,
        "held_soon": 100 * sum(row[4] == "hold" for row in soon) / EDGE,
        "held_late": 100 * sum(row[4] == "hold" for row in late) / EDGE,
        "warns_late": 100 * sum(shaky_late) / max(1, len(shaky_late)),
        "lost_faith": float(sum(not row[5] for row in seen)),  # findings during which he doubts himself
        "trusts_himself_late": 100 * sum(row[5] for row in late) / EDGE,
        "with_him": float(sum(row[6] for row in seen)),
        "turned_away": float(person is not None and not seen[0][6]),  # on the day he tells them
        "no_crash": float(crash == PAST + WAIT - 1),
    }


def run(params, seed):
    n = {**NUMBERS, **params.get("numbers", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = random.Random(f"telling/{seed}")
    rows = [(*(rng.random() for _ in range(6)), {c: gumbel(rng) for c in CHOICES},
             [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
            for _ in range(PAST + WAIT + LOOKING + 1 + AFTER)]
    return play(rows, n, rng.random(), params.get("tells"), params.get("then"))
