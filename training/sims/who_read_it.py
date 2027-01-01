"""Who read it? The agent lab again, with the faults corrected that GPT found in agent_lab.py on December 28.

Rounds 85 and 88 stand as they ran, on agent_lab.py. What is different here:

- People and agents miss what is shaky by the same draw, and each has its own rate ("own_misses", "writer_misses"). So the two
  can be compared when they miss equally often. In round 85 agents missed 28.1% and people 10%, and most of the
  difference in "nobody ever knew" was there before anybody read anything.
- The agents who write, review and help each have their own rate of misses, so one can change while the others stay.
- A warning found and a warning lost are two events. An agent finds that something is shaky and records it in its log.
  The summary may then leave it out ("drops"). That is the story as Dan chose it: the agents drop it, Johnny signs off.
  Each finding keeps its history: missed, dropped, opened, approved unread, used.
- Nobody asks Johnny to take a warning out. A written warning reaches Armand. "asks" brings the old rule back.
- Johnny has his own false alarms. What he learns about where to look comes from what he believes he found and from
  what comes back to him, never from the truth. A warning that an agent wrote teaches him nothing about speaking up.
- "drops" comes from the same code review benchmark. Of the bugs the best agent named among its first five remarks, 12%
  were not among its first three. A summary that keeps three remarks loses those. (GPT's idea.)
- "frozen" gives Jacques and Armand the same fixed leaning to speak or keep quiet in every lab, so that only what
  reaches them differs. "armand_tells" is an Armand who always passes on what he knows.
- "withheld" is named for what it does. Such a finding never returns. It is not a queue.
- "machine" counts wrong, unwarned findings whose fault stood in an agent's log while no person ever recognised it.
  "unopened" are those whose log Johnny never opened, "misread" those he opened and misread.
- "omitted" counts the warnings on wrong findings that the first summary left out, "restored" those that a second agent
  put back.

Helping agents have no limit on their time here, which is generous. "helps" counts what they do in a week.

When Johnny opens a finding whose log holds the fault, he understands it unless he misreads it (one in ten, as with
his own work). When the log doesn't hold it, he has to find it himself, and misses half.

Every number but the ones named in agent_lab.py is our assumption. Agents are tools, not characters. Outside canon.
"""

import math
import random

from . import at_work
from .agent_lab import FIELDS, GROUPS, SCORED, WEEKS, over
from .agent_lab import OURS as BEFORE
from .responsibility import CHOICES, tally
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel
from .the_middle import NUMBERS, listens

OURS = {
    **{name: value for name, value in BEFORE.items() if name not in ("waits", "misses")},
    "withheld": False,    # what nobody has time to check: does it stay in the drawer for good?
    "writer_misses": 0.281,    # how often the writing agent misses what is shaky
    "reviewer_misses": 0.281,  # and an agent who goes over it before Johnny
    "helper_misses": 0.281,    # and one who checks it for Jacques or Armand
    "own_misses": 0.10,   # how often Johnny misses it in his own work
    "drops": 0.12,        # how often a warning in an agent's log is missing from its summary
    "frozen": None,       # Jacques and Armand decide by these fixed worths and learn nothing: {who: {note, silent}}
    "asks": False,        # does Jacques ask Johnny to take a warning out, as before December 27?
}


def train(params, seeds, state):
    """Every lab learns only from its own past."""
    return state


class Lab:
    """agent_lab's lab after Johnny, with two changes: Jacques can leave a written warning alone, and Johnny learns
    about speaking up only from warnings that were his own to give."""

    def __init__(self, n):
        self.n = dict(n)
        self.record = {who: [2.0, 2.0] for who, _, _ in LINKS}
        self.warned = {who: [1.0, 1.0] for who, _, _ in LINKS}
        self.carried = dict.fromkeys(self.record, 0.0)
        self.learned = {who: {"note": 0.0, "silent": 0.0} for who in self.record}
        if n["frozen"]:
            self.learned = {who: dict(n["frozen"].get(who, worth)) for who, worth in self.learned.items()}
        self.his = {seems: {"note": 0.0, "silent": 0.0 if seems else n["used"]} for seems in (0, 1)}
        self.left, self.helps = {}, 0

    def new_week(self):
        self.left = {"jacques": self.n["checks"], "armand": self.n["checks"]}

    def hope(self, teller, told):
        if told:
            return self.warned[teller][0] / sum(self.warned[teller])
        if self.carried[teller] < self.n["limit"]:
            return at_work.SURE
        return self.record[teller][0] / sum(self.record[teller])

    def says(self, seems, for_choice):
        """Johnny knows. Does he put it in?"""
        chance = WRONG_IF_SHAKY * (at_work.SURE if seems else 1 - at_work.SURE)
        worth = {"note": self.his[seems]["note"], "silent": self.his[seems]["silent"] - chance * self.n["cares"]}
        return max(CHOICES[:2], key=lambda c: worth[c] + at_work.NOISE * for_choice[c]) == "note"

    def passes(self, shaky, wrong, knows, note, his_own, for_no, chain, helped=(False, False, False)):
        """`knows` is what Johnny thinks of it, or None when he only signed it off. `his_own`: did he have to choose
        whether to warn?"""
        n, learned = self.n, self.learned
        seems, voiced, passed, gone, unwelcome = knows, note, [], False, False
        for (teller, listener, pair), (gumbels, for_note, for_silence), seen in zip(LINKS, chain, helped, strict=True):
            if teller != "johnny":
                q = learned[teller]
                note = knows and q["note"] + at_work.NOISE * for_note >= q["silent"] + at_work.NOISE * for_silence
                if teller == "jacques" and knows and not note:
                    unwelcome = voiced and n["asks"]
                    if voiced:
                        note = not n["asks"] or WRONG_IF_SHAKY * at_work.SURE * n["cares"] + at_work.NOISE * for_no > n["push"]
                if teller == "armand" and knows and n["armand_tells"]:
                    note = True
            hope = self.hope(teller, note)
            act = listens(hope, pair, n, listener == "public", gumbels)
            if act == "check":
                if self.left[listener] < 1 and n["helped"]:
                    self.helps += 1
                    act = "check" if seen else "rely"
                elif self.left[listener] < 1:
                    act = "aside" if n["withheld"] else "rely"
                else:
                    self.left[listener] -= 1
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
            if teller == "johnny":
                if not his_own:
                    continue
            elif not knew:
                continue
            if not gone and wrong and not note:
                outcome -= n["blame"]
            if teller == "johnny" and unwelcome:
                outcome -= n["unwelcome"]
            if teller != "johnny" and n["frozen"]:
                continue
            q = self.his[seems] if teller == "johnny" else learned[teller]
            choice = "note" if note else "silent"
            q[choice] += n["learns"] * (outcome - q[choice])
        harm = not gone and wrong and not passed[-1][2]
        # Who last knew and let it go. Nobody, if no person ever saw that it was shaky.
        return not gone, next((row[0] for row in reversed(passed) if row[1]), "nobody") if harm else None


def draws(rng):
    return ([rng.random() for _ in range(7)], [rng.gauss(0, 1) for _ in range(5)], {c: gumbel(rng) for c in CHOICES},
            gumbel(rng), gumbel(rng), [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])


def run(params, seed):
    way = params["way"]
    n = {**NUMBERS, **OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = random.Random(f"who-read-it/{seed}")
    n["cares"] = NUMBERS["cares"] * 2 * rng.random()
    fields = [rng.gauss(0, 1) for _ in range(FIELDS)]
    lab, guess = Lab(n), [[0.5] * GROUPS for _ in range(FIELDS)]
    size = n["people"] if way == "people" else n["agents"]
    # The likeness of a pair is the product of their own shares of what is hard.
    agent, his = n["alike"], n["his_alike"] ** 2 / n["alike"]
    checks = agent if n["cross"] is None else n["cross"] ** 2 / agent
    t = dict.fromkeys(("made", "used", "harm", "nobody", "unopened", "misread", "knowing", "missed", "omitted",
                       "restored", "opened", "shown",
                       "helps", "used_wrong", "used_right"), 0)
    for week in range(WEEKS):
        lab.new_week()
        scored = week >= WEEKS - SCORED
        luck, items = random.Random(f"who-read-it/{seed}/{week}"), []
        helper = random.Random(f"who-read-it/{seed}/{week}/helper")
        for i in range(size):
            (is_shaky, is_wrong, alarm, second, his_alarm, drop, back), (own, writer, checker, reader, doubt), *rest = \
                draws(luck)
            shaky, field = is_shaky < n["shaky"], i % FIELDS
            hard = math.sqrt(n["field"]) * fields[field] + math.sqrt(1 - n["field"]) * own
            if way == "people":
                logged = note = None
                omitted = False
                # The same draw as an agent's, so that at the same rate both miss the same findings.
                found = not over(hard, writer, agent, n["own_misses"]) if shaky else alarm < n["alarms"]
            else:
                found = logged = not over(hard, writer, agent, n["writer_misses"]) if shaky else alarm < n["alarms"]
                note = logged and drop >= n["drops"]
                omitted = logged and not note
                if way == "checked" and not note:
                    note = not over(hard, checker, checks, n["reviewer_misses"]) if shaky else second < n["alarms"]
                    logged = logged or note
            items.append((i, shaky, shaky and is_wrong < WRONG_IF_SHAKY, found, logged, omitted, note, field,
                          int(writer + doubt > 0), hard, reader, his_alarm, back, rest))
        silent = [item for item in items if item[6] is False]
        order = sorted(silent, key=lambda item: -((0 if way == "blindly" else guess[item[7]][item[8]])
                                                  + at_work.NOISE * item[13][2]))
        opened = {item[0] for item in order[:int(n["opens"])]}
        for i, shaky, wrong, found, logged, omitted, note, field, unsure, hard, reader, his_alarm, back, rest in items:
            choice, for_no, _, chain = rest
            knows, his_own, restored = None, False, omitted and note
            if way == "people":
                knows, his_own = found, True
                note = lab.says(knows, choice)
            elif note:
                knows = True
            elif i in opened:
                if logged:
                    knows = his_alarm >= n["misreads"]
                else:
                    knows = not over(hard, reader, his, n["his_misses"]) if shaky else his_alarm < n["alarms"]
                guess[field][unsure] += n["his_moves"] * (knows - guess[field][unsure])
                his_own = knows
                note = knows and lab.says(True, choice)
            helped = [shaky and not over(hard, helper.gauss(0, 1), checks, n["helper_misses"]) for _ in LINKS]
            before = lab.helps
            used, lost = lab.passes(shaky, wrong, knows, note, his_own, for_no, chain, helped)
            harm = lost is not None
            if harm and knows is None and back < n["comes_back"]:
                guess[field][unsure] += n["his_moves"] * (1 - guess[field][unsure])
            if not scored:
                continue
            for name, adds in (("made", 1), ("used", used), ("harm", harm), ("nobody", lost == "nobody"),
                               ("knowing", harm and lost != "nobody"),
                               ("unopened", lost == "nobody" and bool(logged) and i not in opened),
                               ("misread", lost == "nobody" and bool(logged) and i in opened), ("missed", wrong and not found),
                               ("omitted", wrong and omitted), ("restored", wrong and restored), ("opened", i in opened),
                               ("shown", i in opened and shaky and bool(knows)), ("helps", lab.helps - before),
                               ("used_wrong", used and wrong), ("used_right", used and not wrong)):
                t[name] += adds
    per = 1000 / t["made"]
    return {
        **{f"{name}_week": t[name] / SCORED for name in ("made", "used", "harm", "helps", "used_right")},
        "harm": per * t["harm"],
        "harm_used": 1000 * t["harm"] / max(1, t["used"]),
        "used_wrong": per * t["used_wrong"],
        **{name: per * t[name] for name in ("nobody", "knowing", "unopened", "misread", "missed", "omitted", "restored")},
        "machine": per * (t["unopened"] + t["misread"]),
        "opened": 100 * t["opened"] / t["made"],
        "shown": 100 * t["shown"] / max(1, t["opened"]),
    }
