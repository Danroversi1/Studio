"""Johnny honestly believes he passed the warning on. Then he finds the draft with the line he deleted.

The chain, its numbers and its listeners are round 40's under pressure to deliver (sims/the_chain.py).
What is new is Johnny's memory. When a wrong finding of his goes public without a note, he believes
he wrote one and that it was lost further along, so his silence never gets the blame. (If a check
catches him at once he can't believe that, as in round 40.)

After at least 100 findings, the first wrong finding that he knew was shaky, passed on in silence
and saw go public is the accident. Everything up to it is the same in every arm. Then:

- he never finds out;
- he remembers at once;
- or, "until" findings later, he finds the draft, and keeps it to himself, or shows Jacques, or
  resolves to write every note from then on.

Finding out does two things. The accident lands on his silence as one experience worth -"wound",
and from then on he remembers what he leaves out (unless he "forgets_again"). If he shows Jacques his drafts, Jacques's record
of him becomes what it would have been had he known of every note Johnny left out, and he is hurt
as if one more finding he was sure of had gone wrong. Nothing here rewards Johnny for owning up.

Every number is our assumption.
"""

import random

from . import at_work
from .kept_offers import FADE
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel, train  # noqa: F401
from .the_chain import NUMBERS as CHAIN

NUMBERS = {**CHAIN, "used": 3.0, "until": 20, "wound": 10.0}
PAST, WAIT, AFTER, EDGE = 100, 200, 100, 25
LONGEST = 40  # the longest "until" tested


def play(rows, n, finds, tells=False, resolves=False, forgets_again=False):
    """finds: None, "at_once" or "later"."""
    record = {who: [2.0, 2.0] for who, _, _ in LINKS}
    drafts = [2.0, 2.0]  # the record Jacques would hold if he saw every note Johnny left out
    carried = dict.fromkeys(record, 0.0)
    learned = {who: {"note": 0.0, "silent": 0.0} for who in record}
    accident, found, seen = None, False, []
    until = int(n["until"])
    for i, (is_shaky, is_wrong, draws) in enumerate(rows):
        if accident is None and i == PAST + WAIT:
            accident = i - 1  # none happened; tests and the summary count these
        if accident is not None:
            if i == accident + 1 + until + AFTER:
                break
            if i == accident + 1 + {None: 10**6, "at_once": 0, "later": until}[finds]:
                found = True
                q = learned["johnny"]
                q["silent"] += n["learns"] * (-n["wound"] - q["silent"])
                if tells:
                    record["johnny"] = list(drafts)
                    carried["johnny"] += n["sensitivity"] * at_work.SURE
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        knows, passed, gone = shaky, [], False
        for (teller, listener, pair), (gumbels, for_note, for_silence) in zip(LINKS, draws, strict=True):
            q = learned[teller]
            note = knows and (teller == "johnny" and resolves and found
                              or q["note"] + at_work.NOISE * for_note >= q["silent"] + at_work.NOISE * for_silence)
            right, bad = record[teller]
            hope = 1 - WRONG_IF_SHAKY if note else at_work.SURE if carried[teller] < n["limit"] else right / (right + bad)
            act = at_work.choose(hope, pair, n, listener != "public", gumbels)
            outcome = -n["effort"] if note else 0.0
            if teller == "johnny" and not note:
                drafts = [FADE * drafts[0] + (not shaky), FADE * drafts[1] + shaky]
            if act == "check":
                if knows and not note:
                    outcome -= n["blame"]
                if not note:
                    fine = not shaky
                    record[teller] = [FADE * right + fine, FADE * bad + (not fine)]
                    if fine:
                        carried[teller] *= n["eases"]
            gone = act == "aside" or act == "check" and wrong
            passed.append([teller, knows, note, hope, act, outcome + (0.0 if gone else n["used"])])
            if gone:
                break
            knows = note or act == "check" and shaky
        for teller, knew, note, hope, act, outcome in passed:
            if not gone and not note and act == "rely":
                right, bad = record[teller]
                record[teller] = [FADE * right + (not wrong), FADE * bad + wrong]
                if wrong:
                    carried[teller] += n["sensitivity"] * hope
                else:
                    carried[teller] *= n["eases"]
            if knew:
                if not gone and wrong and not note and (teller != "johnny" or found and not forgets_again):
                    outcome -= n["blame"]
                choice = "note" if note else "silent"
                learned[teller][choice] += n["learns"] * (outcome - learned[teller][choice])
        harm = not gone and wrong and not passed[-1][2]
        if accident is not None:
            seen.append((shaky, passed[0][2], harm, not gone))
        elif i >= PAST and harm and not passed[0][2]:
            accident = i
    after = seen[until:]
    assert len(after) == AFTER

    def notes(part):
        written = [note for shaky, note, _, _ in part if shaky]
        return 100 * sum(written) / max(1, len(written))

    return {
        "notes_soon": notes(after[:EDGE]),
        "notes_late": notes(after[-EDGE:]),
        "fades": notes(after[:EDGE]) - notes(after[-EDGE:]),
        "harm": float(sum(harm for _, _, harm, _ in after)),
        "harm_since": float(sum(harm for _, _, harm, _ in seen)),
        "used": 100 * sum(used for *_, used in after) / AFTER,
        "no_accident": float(accident == PAST + WAIT - 1),
    }


def run(params, seed):
    n = {**NUMBERS, **params.get("numbers", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = random.Random(f"the-trace/{seed}")
    rows = [(rng.random(), rng.random(), [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
            for _ in range(PAST + WAIT + 1 + LONGEST + AFTER)]
    how = {k: params[k] for k in ("tells", "resolves", "forgets_again") if k in params}
    return play(rows, n, params.get("finds"), **how)
