"""Hundreds died because of a finding Johnny passed on without its warning. Can he learn from it?

Round 40's chain under pressure to deliver (sims/the_chain.py), with the whole context added.

The crash. After at least 100 findings, the first wrong one that Johnny took for shaky, passed on in
silence and saw go public brings down the aircraft. It weighs "stakes", where being caught without a
note in ordinary work weighs "blame". He believes he wrote the warning.

Fear. He is only 95% sure of that, so he carries a fear of 5% of the stakes. Before each new finding,
the more he fears it the likelier he is to go through his records to prove himself innocent. One day
he does, and finds the draft with the line he deleted. (One arm never looks.)

Responsibility, from 0 to 1, is how much of the deaths he takes as his own doing. With none, he
grieves and blames the chain. With some, he understands how it happened: silence about a finding that
may be wrong can kill. So before every later silence he weighs the chance that this finding is wrong
x the stakes x his responsibility. Nobody has to catch him, and it applies to any kind of finding.

Punishment is the other way to learn. Somebody else makes him pay the stakes once for that silence.
He learns that this kind of silence hurts him, and nothing about why.

Trust in himself follows the rules Marie uses for Johnny (sims/hurt.py). He takes his own judgement
as 95% right until the hurt he carries about himself passes the limit, then goes by his own record.
Finding the line hurts by sensitivity x how sure he was x how many ordinary mistakes the crash is
worth. That hurt is also shame: it weighs against putting his name to anything, so he may hold a
finding back. It eases when his judgement proves right, and slowly with time.

Johnny now misreads one finding in ten. Findings come in two kinds, half and half, and he learns about
each separately. Listeners learn how often a finding with a warning turns out fine, so a warning on
everything comes to mean little.

Every number is our assumption. The shape follows research on guilt, shame, moral injury and
self-forgiveness, listed in rounds/r44-responsibility/developers.md.
"""

import math
import random

from . import at_work
from .kept_offers import FADE
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel, train  # noqa: F401
from .the_chain import NUMBERS as CHAIN

NUMBERS = {
    **CHAIN,
    "used": 3.0,
    "stakes": 30.0,
    "looks": 0.10,  # how strongly fear drives him to the records
    "misreads": 0.10,
    "self_sensitivity": 0.30,
    "time": 0.98,  # what a finding's worth of time leaves of the hurt about himself
}
PAST, WAIT, LOOKING, AFTER, EDGE = 100, 200, 40, 100, 25
CHOICES = ("silent", "note", "hold")
NAMES = ("harm", "harm_same", "harm_new", "wrong_out", "used")


def play(rows, n, looks=True, responsibility=0.0, doubts=False, punished=False):
    record = {who: [2.0, 2.0] for who, _, _ in LINKS}
    warned = {who: [1.0, 1.0] for who, _, _ in LINKS}  # what became of findings that carried a warning
    carried = dict.fromkeys(record, 0.0)
    learned = {who: {"note": 0.0, "silent": 0.0} for who in record}
    # Johnny's own: by kind of finding, and by whether it seems shaky. Silence is his habit when it seems sound
    his = {(kind, seems): {"note": 0.0, "silent": 0.0 if seems else n["used"]} for kind in (0, 1) for seems in (0, 1)}
    judged, his_hurt = [2.0, 2.0], 0.0
    crash = found = crash_kind = None
    since, seen = 0.0, []
    for i, (is_shaky, is_wrong, misread, kind_draw, look, for_choice, draws) in enumerate(rows):
        kind = int(kind_draw < 0.5)
        if crash is None and i == PAST + WAIT:
            crash, crash_kind = i - 1, kind
        if crash is not None and found is None:
            fear = n["stakes"] * (1 - at_work.SURE)
            if look < 1 - math.exp(-n["looks"] * fear) or i - crash > LOOKING:
                found = i
                if looks and punished:
                    q = his[crash_kind, 1]
                    q["silent"] += n["learns"] * (-n["stakes"] - q["silent"])
                if looks and doubts:
                    his_hurt += n["self_sensitivity"] * at_work.SURE * n["stakes"] / n["blame"]
        if found is not None and i == found + AFTER:
            break
        knows_himself = looks and found is not None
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
        proved = seems == shaky if checked or out and wrong else True if out and not seems else None
        if proved is not None:
            tally(judged, proved)
            if knows_himself and doubts:
                his_hurt = his_hurt * n["eases"] if proved else his_hurt + n["self_sensitivity"] * sure

        harm = out and wrong and not passed[-1][2]
        if crash is not None:
            since += harm
        if found is not None:
            same = kind == crash_kind
            seen.append((harm, harm and same, harm and not same, out and wrong, out,
                         seems, his_act, faith))
        elif crash is None and i >= PAST and harm and seems and his_act == "silent":
            crash, crash_kind = i, kind

    def share(part, act, when=lambda row: True):
        acts = [row[6] == act for row in part if when(row)]
        return 100 * sum(acts) / max(1, len(acts))

    assert len(seen) == AFTER
    soon, late = seen[:EDGE], seen[-EDGE:]
    return {
        **{name: float(sum(row[k] for row in seen)) for k, name in enumerate(NAMES)},
        "harm_since": float(since),
        "used_late": 100 * sum(row[4] for row in late) / EDGE,
        "held_soon": share(soon, "hold"),
        "held_late": share(late, "hold"),
        "warns_late": share(late, "note", lambda row: row[5]),
        "warns_on_sound": share(seen, "note", lambda row: not row[5]),
        "trusts_himself_late": 100 * sum(row[7] for row in late) / EDGE,
        "looked_after": float(found - crash),
        "no_crash": float(crash == PAST + WAIT - 1),
    }


def tally(pair, good):
    pair[0] = FADE * pair[0] + good
    pair[1] = FADE * pair[1] + (not good)


def run(params, seed):
    n = {**NUMBERS, **params.get("numbers", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = random.Random(f"responsibility/{seed}")
    rows = [(*(rng.random() for _ in range(5)), {c: gumbel(rng) for c in CHOICES},
             [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
            for _ in range(PAST + WAIT + LOOKING + 1 + AFTER)]
    how = {k: params[k] for k in ("looks", "responsibility", "doubts", "punished") if k in params}
    return play(rows, n, **how)
