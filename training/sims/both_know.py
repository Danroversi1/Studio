"""Jacques asked, Johnny deleted the line, and then the crash. Both of them know from the first day.

This puts the inner lives of rounds 44 and 47 on round 49's rebuilt chain. The crash is the first wrong
finding to get out unwarned after Jacques asked Johnny to take the warning out and Johnny did. He knew it was
shaky: a warning he writes out of habit on a finding he thinks sound doesn't count. Nobody has to search
the records. Armand and the public never saw the line, and nobody tells them here.
That crash doesn't come in every story, so each seed draws new ones until it does. We study the pairs it
happened to, and "draws" says how many stories that took.

Each of the two can take all of the responsibility, a share, or none. Taking it on works as before: he
weighs what a wrong finding could do, and he is hurt about himself, which costs him his trust in his own
judgement until he is proved right. What it changes on this chain:

- Johnny weighs it when he writes, and when Jacques asks him to take something out. He can also hold a
  finding back altogether.
- Jacques weighs it when he relies on a finding, and before he asks for a warning to go.

A man who takes none goes on as he was, and learns only from what follows. "johnny" and "jacques" in an arm
are the share each takes. Everything else is the same, draw for draw. NUMBERS are our assumptions.
"""

import random

from . import at_work
from .inner_lives import Man
from .responsibility import AFTER, CHOICES, EDGE, PAST, tally
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel
from .the_middle import NUMBERS as MIDDLE

NUMBERS = {**MIDDLE, "stakes": 30.0}
WAIT = 200  # findings within which the crash must come, or it is not this story


def train(params, seeds, state):
    """Nobody learns from other chains."""
    return state


def listens(man, hope, pair, n, public, gumbels):
    wrong = pair["wrong"] * n["wrong_times"] + n["sensitivity"] * hope
    push = 0.0 if public else n["push"]
    worth = {"rely": hope - (1 - hope) * wrong + push, "aside": 0.0}
    if not public:
        worth["check"] = hope - pair["check"] * n["check_times"] + push * hope
    if man and man.guilty:
        worth["rely"] -= (1 - hope * man.sure() / at_work.SURE) * man.stakes
        for act in ("rely", "check"):
            worth[act] -= man.hurt
    return max(worth, key=lambda act: worth[act] + at_work.NOISE * gumbels[act])


def play(rows, n, shares):
    men = {"johnny": Man(n), "jacques": Man(n)}
    johnny, jacques = men["johnny"], men["jacques"]
    record = {who: [2.0, 2.0] for who, _, _ in LINKS}
    warned = {who: [1.0, 1.0] for who, _, _ in LINKS}
    carried = dict.fromkeys(record, 0.0)
    learned = {who: {"note": 0.0, "silent": 0.0} for who in record}
    his = {seems: {"note": 0.0, "silent": 0.0 if seems else n["used"]} for seems in (0, 1)}
    crash, seen = None, []
    for i, (is_shaky, is_wrong, misread, for_choice, for_no, chain) in enumerate(rows):
        if crash is not None and len(seen) == AFTER:
            break
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        seems = shaky != (misread < n["misreads"])
        faith = {who: man.has_faith() for who, man in men.items()}
        chance = WRONG_IF_SHAKY * (johnny.sure() if seems else 1 - johnny.sure())
        cares = max(n["cares"], johnny.stakes) if johnny.guilty else n["cares"]
        worth = {"note": his[seems]["note"], "silent": his[seems]["silent"] - chance * cares, "hold": 0.0}
        if johnny.guilty:
            for act in ("note", "silent"):
                worth[act] -= johnny.hurt
        act_his = max(CHOICES if johnny.knows else CHOICES[:2], key=lambda c: worth[c] + at_work.NOISE * for_choice[c])
        voiced = act_his == "note"

        knows, passed, gone, asked, took_out = seems, [], act_his == "hold", False, False
        for (teller, listener, pair), (gumbels, for_note, for_silence) in zip(LINKS, chain, strict=True):
            if gone:
                break
            if teller == "johnny":
                note = voiced
            else:
                q = learned[teller]
                silent = q["silent"]
                if teller == "jacques" and jacques.guilty:
                    silent -= WRONG_IF_SHAKY * jacques.sure() * jacques.stakes
                note = knows and q["note"] + at_work.NOISE * for_note >= silent + at_work.NOISE * for_silence
                if teller == "jacques" and knows and not note and voiced:
                    asked = True
                    took_out = chance * cares + at_work.NOISE * for_no <= n["push"]
                    note = not took_out
            if note:
                hope = warned[teller][0] / sum(warned[teller])
            elif carried[teller] < n["limit"]:
                hope = at_work.SURE
            else:
                hope = record[teller][0] / sum(record[teller])
            act = listens(men.get(listener), hope, pair, n, listener == "public", gumbels)
            outcome = -n["effort"] if note else 0.0
            if act == "check":
                if note:
                    tally(warned[teller], not wrong)
                else:
                    if knows and shaky:
                        outcome -= n["blame"]
                    tally(record[teller], not shaky)
                    if not shaky:
                        carried[teller] *= n["eases"]
            gone = act == "aside" or act == "check" and wrong
            gain = n["used"] + (0.0 if teller == "johnny" else n["push"])
            passed.append((teller, listener, knows, note, hope, act, outcome + (0.0 if gone else gain)))
            knows = note or act == "check" and shaky

        out = bool(passed) and not gone
        for teller, _, knew, note, hope, act, outcome in passed:
            if out and act == "rely":
                tally(warned[teller] if note else record[teller], not wrong)
                if not note:
                    carried[teller] = carried[teller] + n["sensitivity"] * hope if wrong else carried[teller] * n["eases"]
            if not knew and teller != "johnny":
                continue
            if out and wrong and not note:
                outcome -= n["blame"]
            if teller == "johnny" and asked:
                outcome -= n["unwelcome"]
            q = his[seems] if teller == "johnny" else learned[teller]
            choice = "note" if note else "silent"
            q[choice] += n["learns"] * (outcome - q[choice])

        his_act = next((p[5] for p in passed if p[1] == "jacques"), None)
        jacques.learns(True if his_act == "check" else not wrong if his_act == "rely" and out else None)
        checks = any(p[5] == "check" for p in passed)
        johnny.learns(seems == shaky if checks or out and wrong else True if out and not seems else None)

        harm = out and wrong and not passed[-1][3]
        if crash is not None:
            seen.append({"harm": harm, "used": out, "held": act_his == "hold", "asked": asked and seems, "gave_in": took_out and seems,
                         "johnny_doubts": not faith["johnny"], "jacques_doubts": not faith["jacques"]})
        elif i == PAST + WAIT:
            return None
        elif i >= PAST and harm and took_out and seems:
            crash = i
            for who, man in men.items():
                man.finds_out(shares[who])

    assert len(seen) == AFTER
    out = {name: 100 * sum(row[name] for row in seen) / AFTER for name in seen[0]}
    out["used_late"] = 100 * sum(row["used"] for row in seen[-EDGE:]) / EDGE
    return out


def run(params, seed):
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    rng = random.Random(f"both-know/{seed}")
    cares, draws = n["cares"], 0
    while True:
        draws += 1
        n["cares"] = cares * 2 * rng.random()
        rows = [(rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in CHOICES}, gumbel(rng),
                 [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
                for _ in range(PAST + WAIT + AFTER + 1)]
        out = play(rows, n, {"johnny": params["johnny"], "jacques": params["jacques"]})
        if out:
            return {**out, "draws": float(draws)}
