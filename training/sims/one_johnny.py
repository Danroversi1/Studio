"""One Johnny, at home and at work. What does his guilt do to Marie, and what do their evenings do to him?

This joins two simulators that never met. Home is the couple: GPT's round 24 engine makes every
invitation, and Marie answers with her record, her hurt and her faith (sims/hurt.py). Work is the
chain with the crash, his responsibility and his trust in himself (sims/responsibility.py). The same
Johnny now lives in both, with one hurt that he carries about himself.

The clock. Each invitation comes with "findings" pieces of work since the last one. Until he finds the
deleted line, the two lives do not touch. He comes home reliably (85% of evenings, 95% with his word).

From work to home. What he carries eats into his commitment to come, by round 38's rule:
commitment = 1 - hurt / "his_limit". With none left he comes 15% of the time, as in round 42's bad spell.

From home to work. An evening they share eases what he carries. When she says no it hurts him, in
proportion to how sure he was of a yes (both round 38). He takes that hurt to work, where it decides
how much he holds back and whether he trusts his own judgement.

- "none": the crash is not his doing. The same couple on the same days, for comparison.
- "apart": he carries it at work, and home is untouched, both ways.
- "one_way": it follows him home, but home gives nothing back.
- "silent": both ways. Marie is told nothing. She sees only a man who stopped coming.
- "tells": both ways, and he tells her the day he finds out. It hurts her at once, as in round 45.
  From then on an absence hurts her less ("knowing" is what is left of the hurt), and while she has
  faith in him her company eases him between evenings too.

Every number is our assumption. Home is modelled in much more depth than work is.
"""

import math
import random

from . import at_work, good_word, hurt, new_couples, round24
from .bad_spell import WELL
from .good_word import key
from .kept_offers import FADE
from .responsibility import AFTER, CHOICES, EDGE, LOOKING, PAST, WAIT, tally
from .responsibility import NUMBERS as WORK
from .telling import PEOPLE
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel

NUMBERS = {
    **WORK,
    "findings": 3,
    "his_limit": 1.0,
    "badly": 0.15,
    "knowing": 0.50,
}


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


class Work:
    """Johnny's work, one finding at a time. On its own it is round 44's Johnny, draw for draw."""

    def __init__(self, n):
        self.n = n
        self.record = {who: [2.0, 2.0] for who, _, _ in LINKS}
        self.warned = {who: [1.0, 1.0] for who, _, _ in LINKS}
        self.carried = dict.fromkeys(self.record, 0.0)
        self.learned = {who: {"note": 0.0, "silent": 0.0} for who in self.record}
        self.his = {(kind, seems): {"note": 0.0, "silent": 0.0 if seems else n["used"]}
                    for kind in (0, 1) for seems in (0, 1)}
        self.judged, self.his_hurt, self.knows, self.guilty = [2.0, 2.0], 0.0, False, False

    def finds_the_line(self, guilty=True):
        self.knows, self.guilty = True, guilty
        if guilty:
            self.his_hurt += self.n["self_sensitivity"] * at_work.SURE * self.n["stakes"] / self.n["blame"]

    def trusts_himself(self):
        return self.his_hurt < self.n["limit"]

    def finding(self, draws):
        n = self.n
        is_shaky, is_wrong, misread, kind_draw, _, for_choice, chain = draws
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        seems = shaky != (misread < n["misreads"])
        faith = self.trusts_himself()
        sure = at_work.SURE if faith else self.judged[0] / sum(self.judged)
        q_his = self.his[int(kind_draw < 0.5), int(seems)]
        worth = {**q_his, "hold": 0.0}
        if self.guilty:
            worth["silent"] -= WRONG_IF_SHAKY * (sure if seems else 1 - sure) * n["stakes"]
            for act in ("silent", "note"):
                worth[act] -= self.his_hurt
        act_his = max(CHOICES if self.knows else CHOICES[:2], key=lambda c: worth[c] + at_work.NOISE * for_choice[c])

        knows, passed, gone, checked = seems, [], act_his == "hold", False
        for (teller, listener, pair), (gumbels, for_note, for_silence) in zip(LINKS, chain, strict=True):
            if gone:
                break
            if teller == "johnny":
                note = act_his == "note"
            else:
                q = self.learned[teller]
                note = knows and q["note"] + at_work.NOISE * for_note >= q["silent"] + at_work.NOISE * for_silence
            if note:
                hope = self.warned[teller][0] / sum(self.warned[teller])
            elif self.carried[teller] < n["limit"]:
                hope = at_work.SURE
            else:
                hope = self.record[teller][0] / sum(self.record[teller])
            act = at_work.choose(hope, pair, n, listener != "public", gumbels)
            outcome = -n["effort"] if note else 0.0
            if act == "check":
                checked = True
                if note:
                    tally(self.warned[teller], not wrong)
                else:
                    if knows and shaky:
                        outcome -= n["blame"]
                    tally(self.record[teller], not shaky)
                    if not shaky:
                        self.carried[teller] *= n["eases"]
            gone = act == "aside" or act == "check" and wrong
            passed.append((teller, knows, note, hope, act, outcome + (0.0 if gone else n["used"])))
            knows = note or act == "check" and shaky

        out = bool(passed) and not gone
        for teller, knew, note, hope, act, outcome in passed:
            if out and act == "rely":
                tally(self.warned[teller] if note else self.record[teller], not wrong)
                if not note:
                    self.carried[teller] = (self.carried[teller] + n["sensitivity"] * hope if wrong
                                            else self.carried[teller] * n["eases"])
            if teller == "johnny":
                q = q_his
            elif knew:
                q = self.learned[teller]
                if out and wrong and not note:
                    outcome -= n["blame"]
            else:
                continue
            choice = "note" if note else "silent"
            q[choice] += n["learns"] * (outcome - q[choice])

        self.his_hurt *= n["time"]
        proved = seems == shaky if checked or out and wrong else True if out and not seems else None
        if proved is not None:
            tally(self.judged, proved)
            if self.guilty:
                self.his_hurt = self.his_hurt * n["eases"] if proved else self.his_hurt + n["self_sensitivity"] * sure
        harm = out and wrong and not passed[-1][2]
        return {"harm": harm, "used": out, "held": act_his == "hold", "faith": faith,
                "crash": harm and seems and act_his == "silent"}


class Home:
    """Johnny and Marie, one invitation at a time. Until he finds the line it is round 42's couple."""

    def __init__(self, n, learned):
        self.n, self.learned = n, learned
        self.world = {**hurt.NUMBERS, "sensitivity": n["sensitivity"]}
        self.record, self.carried, self.expects_yes, self.told = [0.0] * 4, 0.0, 0.5, False

    def is_told(self):
        self.told = True
        self.carried += self.n["sensitivity"] * at_work.SURE * PEOPLE["marie"]["touches"]

    def has_faith(self):
        return self.carried < self.n["limit"]

    def evening(self, invitation, commitment=1.0):
        row, gives, answer, turn_up = invitation
        n, world = self.n, self.world
        kind = "word" if gives < world["gives_word"] else "plain"
        at_best = world["honest_keeps"] if kind == "word" else WELL
        came = turn_up < n["badly"] + (at_best - n["badly"]) * commitment
        faith = self.has_faith()
        hope = hurt.BELIEVES if faith and kind == "word" else hurt.counted(self.learned, kind, self.record)
        yes = answer < hurt.says_yes(row["center"], hope, world)
        pain = world["sensitivity"] * hope * (n["knowing"] if self.told else 1.0) if yes and not came else 0.0
        if yes:
            at = 2 if kind == "word" else 0
            self.record[at] = FADE * self.record[at] + came
            self.record[at + 1] = FADE * self.record[at + 1] + (not came)
            self.carried = self.carried * world["eases"] if came else self.carried + pain
        expected, self.expects_yes = self.expects_yes, FADE * self.expects_yes + (1 - FADE) * yes
        value = (row["good"][1] if came else hurt.WASTED - pain) if yes else -0.01
        return {"yes": yes, "shared": yes and came, "came": came, "faith": faith, "value": value,
                "his_hurt": 0.0 if yes else n["his_sensitivity"] * expected}


def play(findings, evenings, n, arm, learned):
    work, home = Work(n), Home(n, learned)
    every, crash, found, at_work_, at_home = int(n["findings"]), None, None, [], []
    to_home, to_work = arm in ("one_way", "silent", "tells"), arm in ("silent", "tells")
    comfort = PEOPLE["marie"]["comfort"]
    for i, draws in enumerate(findings):
        if crash is None and i == PAST + WAIT:
            crash = i - 1
        if crash is not None and found is None:
            fear = n["stakes"] * (1 - at_work.SURE)
            if draws[4] < 1 - math.exp(-n["looks"] * fear) or i - crash > LOOKING:
                found = i
                work.finds_the_line(guilty=arm != "none")
                if arm == "tells":
                    home.is_told()
        if found is not None and i == found + AFTER:
            break
        got = work.finding(draws)
        if found is None and crash is None and i >= PAST and got["crash"]:
            crash = i
        if home.told and home.has_faith():
            work.his_hurt *= comfort
        if found is not None:
            at_work_.append(got)
        if evenings and i % every == every - 1:
            commitment = max(0.0, 1 - work.his_hurt / n["his_limit"]) if to_home and found is not None else 1.0
            night = home.evening(evenings[(i // every) % len(evenings)], commitment)
            if found is not None:
                at_home.append(night)
                if to_work:
                    work.his_hurt = work.his_hurt * n["eases"] if night["shared"] else work.his_hurt + night["his_hurt"]

    def rate(rows, name):
        return 100 * sum(row[name] for row in rows) / max(1, len(rows))

    return {
        "marie_value": rate(at_home, "value"),
        "marie_faith": rate(at_home, "faith"),
        "marie_faith_late": rate(at_home[-8:], "faith"),
        "yes": rate(at_home, "yes"),
        "shared": rate(at_home, "shared"),
        "shared_late": rate(at_home[-8:], "shared"),
        "would_come": rate(at_home, "came"),
        "lost_faith": 100 - rate(at_work_, "faith"),
        "trusts_himself_late": rate(at_work_[-EDGE:], "faith"),
        "held_soon": rate(at_work_[:EDGE], "held"),
        "held_late": rate(at_work_[-EDGE:], "held"),
        "used": rate(at_work_, "used"),
        "harm": rate(at_work_, "harm"),
        "no_crash": float(crash == PAST + WAIT - 1),
        "no_evenings": float(not evenings),
    }


def run(params, seed):
    state = params["state"]
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    rng = random.Random(f"one-johnny/{seed}")
    findings = [(*(rng.random() for _ in range(5)), {c: gumbel(rng) for c in CHOICES},
                 [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
                for _ in range(PAST + WAIT + LOOKING + 1 + AFTER)]
    _, _, evenings = good_word.invitations(
        seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    return play(findings, list(evenings), n, params["arm"], state["lessons"][key(["sensitivity", n["sensitivity"]])])
