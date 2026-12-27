"""Who read it? The lab when teams of AI agents write the findings and Johnny can open only a few.

Until now every finding, warning and check in the lab was made by a person. In frontier labs of late 2026 agents
write most of the work, one engineer's agents write in a week what they would need ten weeks to read, and agents check
each other (Anthropic, "Scaling agents", 2026). METR's assessment of the same lab (December 2026) tells of agents who
dropped 91 examples against instructions. The owner signed off, apparently without noticing.

Here the chain of rounds 40 to 84 stays as it is from Jacques on. What changes is where a finding comes from:

- "people": Johnny writes all of it himself, a few findings a week. He knows which are shaky and learns, from what
  followed, whether to say so. Round 66's lab.
- "agents": his team writes. An agent puts the warning into the summary unless it misses that the finding is shaky.
  It fears nobody and hides nothing. Johnny opens some of the findings that carry no warning and signs off the rest.
  Where he finds a missing warning, he faces his old choice: put it in, or keep quiet.
- "checked": a second agent goes over every finding without a warning before Johnny sees it. That takes a share of
  the team's effort, so the team delivers less.

Who misses what. Every finding has something hard about it, partly shared by its whole field. A writer, a checking
agent and Johnny each miss it when a mix of that hardness and their own luck is over their limit. "alike" says how
much of the mix is the shared part: near 1, the second agent misses just what the first one missed.

What Johnny opens is learned. He sees a finding's field and how sure the agent says it is, and keeps a guess for each
of how often opening one shows him something. The guess moves with what he opens, and with a wrong finding that comes
back to him. He learns nothing about what he signs off and never hears of again. The agent's stated doubt knows about
its bad luck but not about its blind spot. "blindly" opens findings at random, as a control.

Jacques and Armand can check only so many findings a week. What they would have checked beyond that goes through,
or with "waits" stays in the drawer. With "helped" an agent checks it for them. It finds the fault unless it misses
that the finding is shaky, by the same hardness as the agents who wrote it, and then they go ahead.

The numbers: MISSES and the likeness of Johnny and an agent come from one benchmark of code review (arXiv 2610.13668:
the best agent finds 71.9% of the bugs, 79.6% of those people found and 64.2% of those they did not), where the
people's 50% holds by construction. The likeness of two agents comes from reviews of papers (arXiv 2612.05742: errors
correlate 0.64 for one model run twice, 0.48 for two makes, against 0.19 for two people). That they hold for a missing
warning in a lab is our assumption, and so is every other number. Agents are tools here, not characters. Outside canon.
"""

import math
import random
from statistics import NormalDist

from . import at_work
from .responsibility import CHOICES, tally
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel
from .the_middle import NUMBERS, listens

WEEKS, SCORED = 60, 40
FIELDS, GROUPS = 4, 2
OURS = {
    "people": 20,         # findings a week when Johnny writes them himself
    "agents": 200,        # and when his agents do
    "checking": 1 / 3,    # share of the team's effort that checking takes
    "opens": 10,          # findings Johnny can open in a week
    "checks": 10,         # findings Jacques, and Armand, can check in a week
    "waits": False,       # what they would check but cannot: does it stay in the drawer, or go through?
    "helped": False,      # or does an agent check it for them?
    "misses": 0.281,      # how often an agent misses what is shaky
    "his_misses": 0.50,   # how often Johnny misses it in somebody else's work
    "alarms": 0.10,       # how often either warns of a sound finding
    "alike": 0.64,        # how alike the misses of two agents are
    "cross": None,        # how alike a checking agent of another make is to them. None: the same make
    "armand_tells": False,  # Armand always tells the public what he knows
    "his_alike": 0.28,    # how alike his and an agent's are
    "field": 0.50,        # how much of what is hard belongs to the whole field
    "comes_back": 0.30,   # how often Johnny hears that a finding he signed off was wrong
    "his_moves": 0.10,    # how far one finding moves his guess
}
NORMAL = NormalDist()


def train(params, seeds, state):
    """Every lab learns only from its own past."""
    return state


class Lab:
    """Round 66's lab after Johnny: Jacques, Armand and the public, with a limit on how much a person can check."""

    def __init__(self, n):
        self.n = dict(n)
        self.record = {who: [2.0, 2.0] for who, _, _ in LINKS}
        self.warned = {who: [1.0, 1.0] for who, _, _ in LINKS}
        self.carried = dict.fromkeys(self.record, 0.0)
        self.learned = {who: {"note": 0.0, "silent": 0.0} for who in self.record}
        self.his = {seems: {"note": 0.0, "silent": 0.0 if seems else n["used"]} for seems in (0, 1)}
        self.left = {}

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

    def passes(self, shaky, wrong, knows, note, for_no, chain, helped=(False, False, False)):
        """`knows` is what Johnny thinks of it, or None when he only signed it off."""
        n, learned = self.n, self.learned
        seems, voiced, passed, gone, unwelcome = knows, note, [], False, False
        for (teller, listener, pair), (gumbels, for_note, for_silence), seen in zip(LINKS, chain, helped, strict=True):
            if teller != "johnny":
                q = learned[teller]
                note = knows and q["note"] + at_work.NOISE * for_note >= q["silent"] + at_work.NOISE * for_silence
                if teller == "jacques" and knows and not note:
                    unwelcome = voiced
                    if voiced:
                        note = WRONG_IF_SHAKY * at_work.SURE * n["cares"] + at_work.NOISE * for_no > n["push"]
                if teller == "armand" and knows and n["armand_tells"]:
                    note = True
            hope = self.hope(teller, note)
            act = listens(hope, pair, n, listener == "public", gumbels)
            if act == "check":
                if self.left[listener] < 1 and n["helped"]:
                    act = "check" if seen else "rely"
                elif self.left[listener] < 1:
                    act = "aside" if n["waits"] else "rely"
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
                if seems is None:
                    continue
            elif not knew:
                continue
            if not gone and wrong and not note:
                outcome -= n["blame"]
            if teller == "johnny" and unwelcome:
                outcome -= n["unwelcome"]
            q = self.his[seems] if teller == "johnny" else learned[teller]
            choice = "note" if note else "silent"
            q[choice] += n["learns"] * (outcome - q[choice])
        harm = not gone and wrong and not passed[-1][2]
        # Who last knew and let it go. Nobody, if no person ever saw that it was shaky.
        return not gone, next((row[0] for row in reversed(passed) if row[1]), "nobody") if harm else None


def over(hard, luck, alike, misses):
    """Does this one miss it? The hardness is shared, the luck is their own."""
    return math.sqrt(alike) * hard + math.sqrt(1 - alike) * luck > NORMAL.inv_cdf(1 - misses)


def draws(rng):
    return ([rng.random() for _ in range(4)], [rng.gauss(0, 1) for _ in range(5)], rng.random(),
            {c: gumbel(rng) for c in CHOICES}, gumbel(rng), gumbel(rng),
            [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])


def run(params, seed):
    way = params["way"]
    n = {**NUMBERS, **OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = random.Random(f"agent-lab/{seed}")
    n["cares"] = NUMBERS["cares"] * 2 * rng.random()
    fields = [rng.gauss(0, 1) for _ in range(FIELDS)]
    lab, guess = Lab(n), [[0.5] * GROUPS for _ in range(FIELDS)]
    size = n["people"] if way == "people" else n["agents"]
    if way == "checked":
        size = round(size * (1 - n["checking"]))
    # The likeness of a pair is the product of their own shares of what is hard.
    agent, his = n["alike"], n["his_alike"] ** 2 / n["alike"]
    checks = agent if n["cross"] is None else n["cross"] ** 2 / agent
    t = dict.fromkeys(("made", "used", "harm", "nobody", "johnny", "jacques", "armand", "opened", "shown", "missing"), 0)
    for week in range(WEEKS):
        lab.new_week()
        luck, items = random.Random(f"agent-lab/{seed}/{week}"), []
        helper = random.Random(f"agent-lab/{seed}/{week}/helper")
        for i in range(size):
            (is_shaky, is_wrong, alarm, second), (own, writer, checker, reader, doubt), back, *rest = draws(luck)
            shaky = is_shaky < n["shaky"]
            field = i % FIELDS
            hard = math.sqrt(n["field"]) * fields[field] + math.sqrt(1 - n["field"]) * own
            if way == "people":
                note = None
            else:
                note = not over(hard, writer, agent, n["misses"]) if shaky else alarm < n["alarms"]
                if way == "checked" and not note:
                    note = not over(hard, checker, checks, n["misses"]) if shaky else second < n["alarms"]
            items.append((i, shaky, shaky and is_wrong < WRONG_IF_SHAKY, note, field, int(writer + doubt > 0),
                          (hard, reader), alarm, back, rest))
        silent = [item for item in items if item[3] is False]
        if way == "blindly":
            order = sorted(silent, key=lambda item: item[9][2])
        else:
            order = sorted(silent, key=lambda item: -(guess[item[4]][item[5]] + at_work.NOISE * item[9][2]))
        opened = {item[0] for item in order[:int(n["opens"])]}
        for i, shaky, wrong, note, field, unsure, (hard, reader), alarm, back, (choice, for_no, _, chain) in items:
            knows = None
            if way == "people":
                knows = shaky != (alarm < n["misreads"])
                note = lab.says(knows, choice)
            elif note:
                knows = True
            elif i in opened:
                knows = not over(hard, reader, his, n["his_misses"]) if shaky else alarm < n["alarms"]
                guess[field][unsure] += n["his_moves"] * ((knows and shaky) - guess[field][unsure])
                note = knows and lab.says(True, choice)
            helped = [shaky and not over(hard, helper.gauss(0, 1), checks, n["misses"]) for _ in LINKS]
            used, lost = lab.passes(shaky, wrong, knows, note, for_no, chain, helped)
            harm = lost is not None
            if harm and knows is None and back < n["comes_back"]:
                guess[field][unsure] += n["his_moves"] * (1 - guess[field][unsure])
            if week < WEEKS - SCORED:
                continue
            for name, adds in (("made", 1), ("used", used), ("harm", harm), ("nobody", lost == "nobody"),
                               ("johnny", lost == "johnny"), ("jacques", lost == "jacques"),
                               ("armand", lost == "armand"), ("opened", i in opened),
                               ("shown", i in opened and shaky and bool(knows)),
                               ("missing", shaky and not note)):
                t[name] += adds
    return {
        "made": t["made"] / SCORED,
        "used": t["used"] / SCORED,
        "harm": 1000 * t["harm"] / t["made"],
        "harm_week": t["harm"] / SCORED,
        "harm_used": 1000 * t["harm"] / max(1, t["used"]),
        **{f"lost_{who}": 1000 * t[who] / t["made"] for who in ("nobody", "johnny", "jacques", "armand")},
        "lost_knowing": 1000 * (t["harm"] - t["nobody"]) / t["made"],
        "missing": 1000 * t["missing"] / t["made"],
        "opened": 100 * t["opened"] / t["made"],
        "shown": 100 * t["shown"] / max(1, t["opened"]),
    }
