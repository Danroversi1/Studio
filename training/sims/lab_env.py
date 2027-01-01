"""Round 66's lab as a place to learn in: one finding at a time, with Armand's choices handed to whoever plays.

    lab = Lab(n)
    lab.finding(draws, push, armand)     # armand: an object with acts(sees) and tells(sees), or None

- acts(sees) is asked when a finding reaches him: "rely" (go ahead), "check" or "aside".
- tells(sees) is asked when he has gone ahead and knows that the finding is shaky: does he warn the public?

A player sees only what Armand could: whether Jacques warned him, today's push, and how far Jacques has been right
before. Never whether the finding is wrong. With no player the lab is round 66's usual one, draw for draw
(tests/test_lab_env.py). Johnny, Jacques and the public always follow the chain's own rules.
"""

from . import at_work
from .responsibility import CHOICES, tally
from .the_chain import LINKS, WRONG_IF_SHAKY
from .the_middle import listens


class Lab:
    def __init__(self, n):
        self.n = dict(n)
        self.record = {who: [2.0, 2.0] for who, _, _ in LINKS}
        self.warned = {who: [1.0, 1.0] for who, _, _ in LINKS}
        self.carried = dict.fromkeys(self.record, 0.0)
        self.learned = {who: {"note": 0.0, "silent": 0.0} for who in self.record}
        self.his = {seems: {"note": 0.0, "silent": 0.0 if seems else n["used"]} for seems in (0, 1)}

    def hope(self, teller, told):
        if told:
            return self.warned[teller][0] / sum(self.warned[teller])
        if self.carried[teller] < self.n["limit"]:
            return at_work.SURE
        return self.record[teller][0] / sum(self.record[teller])

    def finding(self, draws, push, armand=None):
        n, his, learned = self.n, self.his, self.learned
        n["push"] = push
        is_shaky, is_wrong, misread, for_choice, for_no, chain = draws
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        seems = shaky != (misread < n["misreads"])
        chance = WRONG_IF_SHAKY * (at_work.SURE if seems else 1 - at_work.SURE)
        worth = {"note": his[seems]["note"], "silent": his[seems]["silent"] - chance * n["cares"]}
        voiced = max(CHOICES[:2], key=lambda c: worth[c] + at_work.NOISE * for_choice[c]) == "note"

        knows, passed, gone, took_out, unwelcome, sees = seems, [], False, False, False, None
        for (teller, listener, pair), (gumbels, for_note, for_silence) in zip(LINKS, chain, strict=True):
            if teller == "johnny":
                note = voiced
            elif teller == "armand" and armand:
                note = bool(knows and armand.tells({**sees, "checked": float(passed[-1][4] == "check")}))
            else:
                q = learned[teller]
                note = knows and q["note"] + at_work.NOISE * for_note >= q["silent"] + at_work.NOISE * for_silence
                if teller == "jacques" and knows and not note:
                    unwelcome = voiced
                    if voiced:
                        note = chance * n["cares"] + at_work.NOISE * for_no > push
                        took_out = not note
            hope = self.hope(teller, note)
            if listener == "armand" and armand:
                sees = {"told": float(note), "push": push, "hope": hope}
                act = armand.acts(sees)
            else:
                act = listens(hope, pair, n, listener == "public", gumbels)
            outcome = -n["effort"] if note else 0.0
            if act == "check":
                if note:
                    tally(self.warned[teller], not wrong)
                else:
                    if knows and shaky:
                        outcome -= n["blame"]
                    tally(self.record[teller], not shaky)
                    if not shaky:
                        self.carried[teller] *= n["eases"]
            gone = act == "aside" or act == "check" and wrong
            gain = n["used"] + (0.0 if teller == "johnny" else push)
            passed.append((teller, knows, note, hope, act, outcome + (0.0 if gone else gain)))
            if gone:
                break
            knows = note or act == "check" and shaky

        for teller, knew, note, hope, act, outcome in passed:
            if not gone and act == "rely":
                tally(self.warned[teller] if note else self.record[teller], not wrong)
                if not note:
                    self.carried[teller] = (self.carried[teller] + n["sensitivity"] * hope if wrong
                                            else self.carried[teller] * n["eases"])
            if not knew and teller != "johnny":
                continue
            if not gone and wrong and not note:
                outcome -= n["blame"]
            if teller == "johnny" and unwelcome:
                outcome -= n["unwelcome"]
            q = his[seems] if teller == "johnny" else learned[teller]
            choice = "note" if note else "silent"
            q[choice] += n["learns"] * (outcome - q[choice])

        reached = len(passed) > 1
        ahead = len(passed) > 2
        return {
            "used": not gone,
            "harm": not gone and wrong and not passed[-1][2],
            "took_out": seems and shaky and took_out,
            "warned": reached and passed[1][2],
            "ahead": reached and passed[1][2] and ahead,
            "checked": reached and passed[1][4] == "check",
            "knew": ahead and passed[2][1],
            "told": ahead and passed[2][2],
        }
