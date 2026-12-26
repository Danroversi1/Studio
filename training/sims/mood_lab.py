"""Round 66's lab in a public mood. The same push lands on people who feel hopeful, or afraid.

    lab = Lab(n)
    lab.finding(draws, push, moods, feel)     # moods: {"johnny": -0.4, "armand": 0.9, ...}, each from -1 to 1

A mood runs from -1 (fear) to 1 (euphoria). Each person has their own, because each hears the world through their own
media bubble. "feel" is how strongly moods work. By the factor exp(feel * mood):

- a hopeful Jacques or Armand feels a push more, because there is more to win and to miss;
- whoever is hopeful finds a mistake less likely to matter, as a listener and, for Johnny, in "cares".

Fear does the opposite. That a mood from one source colours how risky everything else looks is well shown (Johnson and
Tversky 1983, doi 10.1037/0022-3514.45.1.20). So is that fearful people see more risk and choose more carefully, and
that angry and happy people see less (Lerner and Keltner 2001, doi 10.1037/0022-3514.81.1.146). How strongly it works
on a safety warning is our assumption.

With feel 0 this is lab_env.Lab with no player, draw for draw (tests/test_mood_lab.py).
"""

import math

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

    def finding(self, draws, push, moods=None, feel=0.0):
        n, his, learned = self.n, self.his, self.learned
        lifts = {who: math.exp(feel * mood) for who, mood in (moods or {}).items()}
        presses = {who: push * lifts.get(who, 1.0) for who in ("jacques", "armand")}
        cares = n["cares"] / lifts.get("johnny", 1.0)
        is_shaky, is_wrong, misread, for_choice, for_no, chain = draws
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        seems = shaky != (misread < n["misreads"])
        chance = WRONG_IF_SHAKY * (at_work.SURE if seems else 1 - at_work.SURE)
        worth = {"note": his[seems]["note"], "silent": his[seems]["silent"] - chance * cares}
        voiced = max(CHOICES[:2], key=lambda c: worth[c] + at_work.NOISE * for_choice[c]) == "note"

        knows, passed, gone, took_out, unwelcome = seems, [], False, False, False
        for (teller, listener, pair), (gumbels, for_note, for_silence) in zip(LINKS, chain, strict=True):
            if teller == "johnny":
                note = voiced
            else:
                q = learned[teller]
                note = knows and q["note"] + at_work.NOISE * for_note >= q["silent"] + at_work.NOISE * for_silence
                if teller == "jacques" and knows and not note:
                    unwelcome = voiced
                    if voiced:
                        note = chance * cares + at_work.NOISE * for_no > presses["jacques"]
                        took_out = not note
            hope = self.hope(teller, note)
            feels = {**n, "push": presses.get(listener, push), "wrong_times": n["wrong_times"] / lifts.get(listener, 1.0)}
            act = listens(hope, pair, feels, listener == "public", gumbels)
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
            gain = n["used"] + (0.0 if teller == "johnny" else presses[teller])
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
