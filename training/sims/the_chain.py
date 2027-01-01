"""One finding passes from Johnny to Jacques to Armand to the public. Does its caveat arrive?

Some findings are shaky: Johnny knows that they rest on too little, and half of them are wrong.
He can pass a finding on with a note saying so, or without. Jacques and Armand face the same
choice whenever they know. Nobody is told to hide anything. Each teller only learns, from what
happened to them before, what tends to follow a note and what tends to follow silence:

- their finding is used: worth "used" (more under pressure to deliver);
- writing a note costs "effort";
- a check that finds a missing note, or a wrong finding that goes public without one: costs "blame";
- a check hurts a teller who takes it "personally", as in rounds 38 and 39.

A listener relies, checks or sets aside exactly as in round 39 (sims/at_work.py), with the same
costs. With a note they are 50% sure. Without one they go by faith or by the teller's record. A
check shows whether the finding is shaky and whether it is wrong, and a wrong one stops there. The
public cannot check. What is published without a note counts as unwarned.

This is a small simulator of our own, and every number is our assumption. People being slow to
pass on bad news, and staying silent upward for fear of the consequences, are well documented
(Rosen and Tesser 1970, doi 10.2307/2786156; Milliken et al. 2003, doi 10.1111/1467-6486.00387).
"""

import math
import random

from . import at_work
from .kept_offers import FADE

LINKS = (("johnny", "jacques", at_work.PAIRS["jacques_on_johnny"]),
         ("jacques", "armand", at_work.PAIRS["armand_on_jacques"]),
         ("armand", "public", {"wrong": 1.0, "check": 0.0}))
NUMBERS = {
    **at_work.NUMBERS,
    "shaky": 0.30,
    "used": 1.0,
    "effort": 0.10,
    "blame": 2.0,
    "learns": 0.20,  # how much the latest experience counts for a teller
}
WRONG_IF_SHAKY = 0.50
PAST, SCORED = 100, 200
ACTS = ("rely", "aside", "check")


def train(params, seeds, state):
    """Each chain learns only from its own past."""
    return state


def gumbel(rng):
    return -math.log(-math.log(rng.random()))


def play(rows, n, checks, personally, always):
    record = {who: [2.0, 2.0] for who, _, _ in LINKS}
    carried, expects = dict.fromkeys(record, 0.0), dict.fromkeys(record, 0.5)
    learned = {who: {"note": 0.0, "silent": 0.0} for who in record}
    t = dict.fromkeys(("shaky", "arrived", "unwarned", "unwarned_wrong", "stopped",
                       "dropped_johnny", "dropped_jacques", "dropped_armand", "published", "checked"), 0.0)
    for i, (is_shaky, is_wrong, draws) in enumerate(rows):
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        scored, knows, passed, gone, dropped = i >= PAST, shaky, [], False, None
        for (teller, listener, pair), (gumbels, for_note, for_silence) in zip(LINKS, draws, strict=True):
            q = learned[teller]
            note = knows and (teller == always or q["note"] + at_work.NOISE * for_note
                              >= q["silent"] + at_work.NOISE * for_silence)
            if knows and not note and dropped is None:
                dropped = teller
            right, bad = record[teller]
            hope = 1 - WRONG_IF_SHAKY if note else at_work.SURE if carried[teller] < n["limit"] else right / (right + bad)
            act = at_work.choose(hope, pair, n, checks and listener != "public", gumbels)
            outcome = -n["effort"] if note else 0.0
            if act == "check":
                if personally:
                    outcome -= n["his_sensitivity"] * expects[teller]
                if knows and not note:
                    outcome -= n["blame"]
                if not note:
                    fine = not shaky
                    record[teller] = [FADE * right + fine, FADE * bad + (not fine)]
                    if fine:
                        carried[teller] *= n["eases"]
            expects[teller] = FADE * expects[teller] + (1 - FADE) * (act == "rely")
            t["checked"] += scored and act == "check"
            gone = act == "aside" or act == "check" and wrong
            passed.append([teller, knows, note, hope, act, outcome + (0.0 if gone else n["used"])])
            if gone:
                break
            knows = note or act == "check" and shaky
        for teller, knew, note, hope, act, outcome in passed:
            if not gone and not note and act == "rely":  # it went public, and now everyone sees how it turned out
                right, bad = record[teller]
                record[teller] = [FADE * right + (not wrong), FADE * bad + wrong]
                if wrong:
                    carried[teller] += n["sensitivity"] * hope
                else:
                    carried[teller] *= n["eases"]
            if knew:
                if not gone and wrong and not note:
                    outcome -= n["blame"]
                choice = "note" if note else "silent"
                learned[teller][choice] += n["learns"] * (outcome - learned[teller][choice])
        if scored:
            t["published"] += not gone
            if shaky:
                warned = passed[-1][2]
                t["shaky"] += 1
                t["stopped"] += gone
                t["arrived"] += not gone and warned
                t["unwarned"] += not gone and not warned
                t["unwarned_wrong"] += not gone and not warned and wrong
                if dropped:
                    t[f"dropped_{dropped}"] += 1
    per = 100 / max(1, t["shaky"])
    out = {k: per * v for k, v in t.items() if k not in ("shaky", "published", "checked")}
    return {**out, "published": 100 * t["published"] / SCORED, "checked": 100 * t["checked"] / SCORED}


def run(params, seed):
    n = {**NUMBERS, **params.get("numbers", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = random.Random(f"the-chain/{seed}")
    rows = [(rng.random(), rng.random(), [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
            for _ in range(PAST + SCORED)]
    return play(rows, n, params["checks"], params["personally"], params.get("always"))
