"""One world: work, home and everybody's knowledge on the same clock. What does a day in one do to the others?

This joins what the last rounds built apart. The lab is round 49's chain with round 50's Johnny and Jacques.
Home is GPT's round 24 couple with Marie's hurt and faith, as in round 46. Who knows what, and from whom, is
round 51's. There is one Johnny, with one hurt he carries about himself, and one calendar.

Before day 0 the lab and the couple live side by side until Jacques asks, Johnny deletes, and the finding
turns out wrong. Then come 60 days. On weekdays the lab handles a finding. Every third evening is one of the
couple's invitations. Any day, people can meet, ask and pass on what they know.

What each part does to the others:

- The hurt Johnny carries from the lab eats into his commitment to come home, and closes him when he is
  asked. An evening they share eases it, and Marie's no adds to it.
- Marie asks on an evening when she has lost faith in him. Once told she knows why he was absent, and
  while she has faith in him she eases him every day.
- Ilya and the Newscaster ask as in round 51. The Newscaster's broadcast reaches everybody the same day.
- The broadcast shames Johnny in public and makes a missing warning cost more at the lab ("scrutiny").
- If Marie learns it from the broadcast, it hurts her as being told does, and again because he kept it.

"names" says to whom Johnny tells the whole truth, that Jacques asked him: "all", "close" (Marie and Ilya) or
"nobody". What the Newscaster doesn't hear isn't on air. With "moved", a Jacques whose part is left out on air
takes responsibility that day, for as much as Johnny does. Johnny takes half from day 0, and Jacques none.

Every number is an assumption, ours or an earlier round's. Nothing here is canon except how the line was deleted.
"""

import random

from . import (
    at_work,
    good_word,
    new_couples,
    one_johnny,
    round24,
    the_middle,
    the_world,
)
from .both_know import listens
from .good_word import key
from .inner_lives import Man
from .one_johnny import Home, tally
from .telling import NUMBERS as TELLING
from .telling import PEOPLE
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel

CHOICES = ("silent", "note", "hold")
PAST, WAIT, DAYS, LATE = 60, 240, 60, 20
WORLD = ("ilya_asks", "newscaster_asks", "agent_asks", "unasked", "jacques_tells", "jacques_answers", "armand_asks",
         "airs", "passes_on")
NUMBERS = {
    **one_johnny.NUMBERS,
    **the_middle.NUMBERS,
    **{name: the_world.NUMBERS[name] for name in WORLD},
    "stakes": 30.0,
    "opens": 0.50,
    "marie_asks": 0.50,
    "scrutiny": TELLING["scrutiny"],
    "public_shame": TELLING["public_shame"],
    "share": 0.5,
}


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


class Lab:
    """Round 50's chain, one finding at a time."""

    def __init__(self, n):
        self.n, self.johnny, self.jacques = n, Man(n), Man(n)
        self.record = {who: [2.0, 2.0] for who, _, _ in LINKS}
        self.warned = {who: [1.0, 1.0] for who, _, _ in LINKS}
        self.carried = dict.fromkeys(self.record, 0.0)
        self.learned = {who: {"note": 0.0, "silent": 0.0} for who in self.record}
        self.his = {seems: {"note": 0.0, "silent": 0.0 if seems else n["used"]} for seems in (0, 1)}

    def finding(self, draws):
        n, johnny, jacques = self.n, self.johnny, self.jacques
        is_shaky, is_wrong, misread, for_choice, for_no, chain = draws
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        seems = shaky != (misread < n["misreads"])
        doubts = not johnny.has_faith()
        chance = WRONG_IF_SHAKY * (johnny.sure() if seems else 1 - johnny.sure())
        cares = max(n["cares"], johnny.stakes) if johnny.guilty else n["cares"]
        worth = {"note": self.his[seems]["note"], "silent": self.his[seems]["silent"] - chance * cares, "hold": 0.0}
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
                q = self.learned[teller]
                silent = q["silent"]
                if teller == "jacques" and jacques.guilty:
                    silent -= WRONG_IF_SHAKY * jacques.sure() * jacques.stakes
                note = knows and q["note"] + at_work.NOISE * for_note >= silent + at_work.NOISE * for_silence
                if teller == "jacques" and knows and not note and voiced:
                    asked = True
                    took_out = chance * cares + at_work.NOISE * for_no <= n["push"]
                    note = not took_out
            if note:
                hope = self.warned[teller][0] / sum(self.warned[teller])
            elif self.carried[teller] < n["limit"]:
                hope = at_work.SURE
            else:
                hope = self.record[teller][0] / sum(self.record[teller])
            man = jacques if listener == "jacques" else None
            act = listens(man, hope, pair, n, listener == "public", gumbels)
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
            gain = n["used"] + (0.0 if teller == "johnny" else n["push"])
            passed.append((teller, listener, knows, note, hope, act, outcome + (0.0 if gone else gain)))
            knows = note or act == "check" and shaky

        out = bool(passed) and not gone
        for teller, _, knew, note, hope, act, outcome in passed:
            if out and act == "rely":
                tally(self.warned[teller] if note else self.record[teller], not wrong)
                if not note:
                    self.carried[teller] = (self.carried[teller] + n["sensitivity"] * hope if wrong
                                            else self.carried[teller] * n["eases"])
            if not knew and teller != "johnny":
                continue
            if out and wrong and not note:
                outcome -= n["blame"]
            if teller == "johnny" and asked:
                outcome -= n["unwelcome"]
            q = self.his[seems] if teller == "johnny" else self.learned[teller]
            choice = "note" if note else "silent"
            q[choice] += n["learns"] * (outcome - q[choice])

        his_act = next((p[5] for p in passed if p[1] == "jacques"), None)
        jacques.learns(True if his_act == "check" else not wrong if his_act == "rely" and out else None)
        checks = any(p[5] == "check" for p in passed)
        johnny.learns(seems == shaky if checks or out and wrong else True if out and not seems else None)
        harm = out and wrong and not passed[-1][3]
        return {"harm": harm, "used": out, "held": act_his == "hold", "gave_in": took_out and seems, "doubts": doubts,
                "crash": harm and took_out and seems}


def play(rng, evenings, n, arm, learned):
    """One story, or None if the crash doesn't come about this way."""
    n = dict(n)
    lab, home = Lab(n), Home(n, learned)
    johnny, jacques = lab.johnny, lab.jacques

    def draws():
        return (rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in CHOICES}, gumbel(rng),
                [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])

    crash, night = False, 0
    for i in range(PAST + WAIT):
        crash = lab.finding(draws())["crash"] and i >= PAST
        if evenings and i % 3 == 2:
            home.evening(evenings[night % len(evenings)])
            night += 1
        if crash:
            break
    if not crash:
        return None
    johnny.finds_out(n["share"])
    jacques.finds_out(0.0)
    blow = johnny.hurt
    knows = {"johnny": (0, None, None), "jacques": (0, None, None)}  # day, from whom, (origin, is it whole)
    heard, reported, acted, aired, rumour, moved = {}, {}, None, None, False, None
    names = {"all": ("marie", "ilya", "newscaster", "agent"), "close": ("marie", "ilya"), "nobody": ()}[arm["names"]]
    work, nights = [], []

    def learns(who, day, teller, account):
        if who in knows:
            return
        knows[who] = (day, teller, account)
        if who == "marie":
            home.carried *= n["knowing"]
            home.is_told()
            if teller == "air":
                home.carried += n["sensitivity"] * at_work.SURE  # he let her hear it from somebody else

    for day in range(1, DAYS + 1):
        # The same draws every day in every arm, so that arms differ only where the story does.
        finding = draws()
        met = {pair: rng.random() < chance for pair, chance in the_world.MEETS.items()}
        luck = {name: rng.random() for name in (
            "marie_asks", "marie", "ilya_asks", "ilya", "newscaster_asks", "newscaster", "agent_asks", "agent",
            "armand_asks", "jacques_tells", "airs", "ilya_on", "newscaster_on", "mrx_on", "armand_on")}

        if day % 7 not in (6, 0):
            work.append(lab.finding(finding))
        if "marie" in knows and home.has_faith():
            johnny.hurt *= PEOPLE["marie"]["comfort"]
        if "ilya" in knows and knows["ilya"][1] == "johnny" and met["johnny", "ilya"]:
            johnny.hurt *= n["eases"]
        asks_tonight = False
        if evenings and day % 3 == 0:
            commitment = max(0.0, 1 - johnny.hurt / n["his_limit"])
            got = home.evening(evenings[night % len(evenings)], commitment)
            night += 1
            nights.append(got)
            johnny.hurt = johnny.hurt * n["eases"] if got["shared"] else johnny.hurt + got["his_hurt"]
            asks_tonight = not home.has_faith()

        for who in ("marie", "ilya", "newscaster", "agent"):
            if who in knows or not arm.get("opens", True) or not (asks_tonight if who == "marie" else met["johnny", who]):
                continue
            chance = 1.0 if who == "newscaster" and rumour else n[f"{who}_asks"]
            opens = n["opens"] / (1 + johnny.hurt) * (1.0 if luck[f"{who}_asks"] < chance else n["unasked"])
            if luck[who] < opens:
                learns(who, day, "johnny", ("johnny", who in names))
        if day == arm.get("tells_marie"):
            learns("marie", day, "johnny", ("johnny", "marie" in names))
        if met["jacques", "armand"] and "armand" not in knows:
            tells = n["jacques_answers"] if luck["armand_asks"] < n["armand_asks"] else n["jacques_tells"]
            if luck["jacques_tells"] < tells:
                learns("armand", day, "jacques", ("jacques", jacques.guilty))
        if "armand" in knows and met["armand", "mrx"] and luck["armand_on"] < n["passes_on"]:
            learns("mrx", day, "armand", knows["armand"][2])
        for teller in ("ilya", "newscaster", "mrx"):
            if teller in knows and met[teller, "agent"] and luck[f"{teller}_on"] < n["passes_on"]:
                learns("agent", day, teller, knows[teller][2])
                heard[teller] = knows[teller][2]
        if "agent" in knows and knows["agent"][1] == "johnny":
            heard["johnny"] = knows["agent"][2]
        rumour = rumour or "mrx" in knows and met["mrx", "newscaster"]
        if heard and met["agent", "director"]:
            reported.update(heard)
            learns("director", day, "agent", next(iter(heard.values())))

        if arm.get("airs", True) and aired is None and "newscaster" in knows and (
                luck["airs"] < n["airs"] * (2 if rumour else 1)):
            aired = (day, knows["newscaster"][2])
            for who in the_world.CAST:
                learns(who, day, "air", aired[1])
            n["blame"] *= n["scrutiny"]
            johnny.hurt += n["public_shame"] * blow
            if arm.get("moved") and not aired[1][1]:
                jacques.finds_out(n["share"])
                moved = day
        origins = {account[0] for account in (*reported.values(), *([aired[1]] if aired else []))}
        if acted is None and len(origins) >= 2:
            acted = day

    def rate(rows, name):
        return 100 * sum(row[name] for row in rows) / max(1, len(rows))

    return {
        "used": rate(work, "used"),
        "harm": rate(work, "harm"),
        "gave_in": rate(work, "gave_in"),
        "johnny_doubts": rate(work, "doubts"),
        "used_late": rate(work[-LATE:], "used"),
        "shared": rate(nights, "shared"),
        "marie_value": rate(nights, "value"),
        "marie_faith": rate(nights, "faith"),
        "marie_from_johnny": 100.0 * ("marie" in knows and knows["marie"][1] == "johnny"),
        "marie_from_air": 100.0 * ("marie" in knows and knows["marie"][1] == "air"),
        "marie_never": 100.0 * ("marie" not in knows),
        "marie_knows_better": 100.0 * bool(aired and not aired[1][1] and knows["marie"][2][1]),
        "armand_from_air": 100.0 * ("armand" in knows and knows["armand"][1] == "air"),
        "aired": 100.0 * bool(aired),
        "acted": 100.0 * bool(acted),
        "moved": 100.0 * bool(moved),
        "no_evenings": float(not evenings),
    }


def run(params, seed):
    state = params["state"]
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    _, _, evenings = good_word.invitations(
        seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    evenings, learned = list(evenings), state["lessons"][key(["sensitivity", n["sensitivity"]])]
    cares, tries = n["cares"], 0
    while True:
        tries += 1
        rng = random.Random(f"one-world/{seed}/{tries}")
        n["cares"] = cares * 2 * rng.random()
        out = play(rng, evenings, n, params, learned)
        if out:
            return {**out, "tries": float(tries)}
