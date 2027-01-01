"""Armand, Jacques and Johnny each have an inner life. After the crash, who takes responsibility?

Round 44's chain (sims/responsibility.py), where only Johnny could feel anything. Now all three men have
what he has: trust in the others, trust in themselves, hurt they carry about themselves, fear after the
crash, and responsibility. Each follows the same rules, with his own place in the chain.

- Johnny's silence is what he answers for, as before.
- Jacques and Armand were never told. What they can answer for is that they did not ask: each relied on
  a finding without checking it. A man who takes that on weighs, before he relies again, the chance that
  this one is wrong x the stakes.
- Armand also sets the pressure. If he takes responsibility, being used is worth "calm" from then on.

All three fear it was their doing, and look into it, each on his own day. Whoever takes responsibility
also loses trust in himself. That hurt weighs against passing anything on, eases when his judgement
proves right, and slowly with time. A man who does not take it on goes on exactly as he was.

"who" names the men who take responsibility. "share" is how much of it each of them takes: all of it, or
a third when they carry it between them. Everything else is the same draw for draw. NUMBERS are
our assumptions, not canon. This is still a small simulator of our own.
"""

import math
import random

from . import at_work
from .responsibility import AFTER, CHOICES, EDGE, LOOKING, PAST, WAIT, tally
from .responsibility import NUMBERS as BEFORE
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel

NUMBERS = {**BEFORE, "calm": 1.0}
MEN = ("johnny", "jacques", "armand")


def train(params, seeds, state):
    """Nobody learns from other chains."""
    return state


class Man:
    """What each of them carries about himself."""

    def __init__(self, n):
        self.n, self.judged, self.hurt, self.knows, self.guilty = n, [2.0, 2.0], 0.0, False, False

    def finds_out(self, share):
        self.knows, self.guilty, self.stakes = True, share > 0, share * self.n["stakes"]
        if self.guilty:
            self.hurt += self.n["self_sensitivity"] * at_work.SURE * self.stakes / self.n["blame"]

    def has_faith(self):
        return self.hurt < self.n["limit"]

    def sure(self):
        return at_work.SURE if self.has_faith() else self.judged[0] / sum(self.judged)

    def learns(self, proved):
        """proved is None when nobody found out whether he had judged it right."""
        self.hurt *= self.n["time"]
        if proved is None:
            return
        tally(self.judged, proved)
        if self.guilty:
            self.hurt = self.hurt * self.n["eases"] if proved else self.hurt + self.n["self_sensitivity"] * self.sure()


def listens(man, hope, pair, n, public, gumbels):
    """Round 39's choice, and for a man who has taken responsibility, what relying could do."""
    wrong = pair["wrong"] * n["wrong_times"] + n["sensitivity"] * hope
    worth = {"rely": hope - (1 - hope) * wrong, "aside": 0.0}
    if not public:
        worth["check"] = hope - pair["check"] * n["check_times"]
    if man and man.guilty:
        trusted = hope * man.sure() / at_work.SURE  # one who doubts himself doubts his reading of others too
        worth["rely"] -= (1 - trusted) * man.stakes
        for act in ("rely", "check"):
            worth[act] -= man.hurt / n["used"]
    return max(worth, key=lambda act: worth[act] + at_work.NOISE * gumbels[act])


def play(rows, n, who=(), share=1.0):
    n = dict(n)
    men = {name: Man(n) for name in MEN}
    record = {name: [2.0, 2.0] for name in MEN}
    warned = {name: [1.0, 1.0] for name in MEN}
    carried = dict.fromkeys(MEN, 0.0)
    learned = {name: {"note": 0.0, "silent": 0.0} for name in MEN}
    his = {(kind, seems): {"note": 0.0, "silent": 0.0 if seems else n["used"]} for kind in (0, 1) for seems in (0, 1)}
    johnny, crash, seen = men["johnny"], None, []
    for i, (is_shaky, is_wrong, misread, kind_draw, looks, for_choice, draws) in enumerate(rows):
        if crash is None and i == PAST + WAIT:
            crash = i - 1
        if crash is not None:
            if i == crash + 1 + LOOKING + AFTER:
                break
            fear = 1 - math.exp(-n["looks"] * n["stakes"] * (1 - at_work.SURE))
            for name, look in zip(MEN, looks, strict=True):
                if not men[name].knows and (look < fear or i - crash > LOOKING):
                    men[name].finds_out(share * (name in who))
                    if name == "armand" and name in who:
                        n["used"] = n["calm"]
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        seems = shaky != (misread < n["misreads"])
        q_his = his[int(kind_draw < 0.5), int(seems)]
        worth = {**q_his, "hold": 0.0}
        if johnny.guilty:
            may_be_wrong = WRONG_IF_SHAKY * (johnny.sure() if seems else 1 - johnny.sure())
            worth["silent"] -= may_be_wrong * johnny.stakes
            for act in ("silent", "note"):
                worth[act] -= johnny.hurt
        act_his = max(CHOICES if johnny.knows else CHOICES[:2], key=lambda c: worth[c] + at_work.NOISE * for_choice[c])
        faith = {name: man.has_faith() for name, man in men.items()}

        knows, passed, gone, checks, stopped_by = seems, [], act_his == "hold", 0, None
        if gone:
            stopped_by = "johnny"
        for (teller, listener, pair), (gumbels, for_note, for_silence) in zip(LINKS, draws, strict=True):
            if gone:
                break
            if teller == "johnny":
                note = act_his == "note"
            else:
                q = learned[teller]
                note = knows and q["note"] + at_work.NOISE * for_note >= q["silent"] + at_work.NOISE * for_silence
            if note:
                hope = warned[teller][0] / sum(warned[teller])
            else:
                hope = at_work.SURE if carried[teller] < n["limit"] else record[teller][0] / sum(record[teller])
            act = listens(men.get(listener), hope, pair, n, listener == "public", gumbels)
            outcome = -n["effort"] if note else 0.0
            if act == "check":
                checks += 1
                if note:
                    tally(warned[teller], not wrong)
                else:
                    if knows and shaky:
                        outcome -= n["blame"]
                    tally(record[teller], not shaky)
                    if not shaky:
                        carried[teller] *= n["eases"]
            gone = act == "aside" or act == "check" and wrong
            if gone:
                stopped_by = listener
            passed.append((teller, listener, knows, note, hope, act, outcome + (0.0 if gone else n["used"])))
            knows = note or act == "check" and shaky

        out = bool(passed) and not gone
        for teller, listener, knew, note, hope, act, outcome in passed:
            if out and act == "rely":
                tally(warned[teller] if note else record[teller], not wrong)
                if not note:
                    carried[teller] = carried[teller] + n["sensitivity"] * hope if wrong else carried[teller] * n["eases"]
            if teller == "johnny":
                q = q_his
            elif knew:
                q = learned[teller]
                if out and wrong and not note:
                    outcome -= n["blame"]
            else:
                q = None
            if q is not None:
                choice = "note" if note else "silent"
                q[choice] += n["learns"] * (outcome - q[choice])
            if listener in men:
                # He judged it well if what he let through was right, or what he looked into was worth looking into.
                men[listener].learns(True if act == "check" else not wrong if act == "rely" and out else None)
        for name in ("jacques", "armand"):
            if name not in [p[1] for p in passed]:
                men[name].learns(None)  # it never reached him
        johnny.learns(seems == shaky if checks or out and wrong else True if out and not seems else None)

        if crash is not None:
            seen.append({"harm": out and wrong and not passed[-1][3], "wrong_out": out and wrong, "used": out,
                         "checks": checks, "held": act_his == "hold",
                         **{f"{name}_doubts": not faith[name] for name in MEN},
                         **{f"{name}_stops": stopped_by == name for name in MEN}})
        elif i >= PAST and out and wrong and not passed[-1][3] and seems and act_his == "silent":
            crash = i

    seen = seen[-AFTER:]
    assert len(seen) == AFTER
    out = {name: 100 * sum(row[name] for row in seen) / AFTER for name in seen[0]}
    out["used_late"] = 100 * sum(row["used"] for row in seen[-EDGE:]) / EDGE
    out["no_crash"] = float(crash == PAST + WAIT - 1)
    return out


def run(params, seed):
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    rng = random.Random(f"inner-lives/{seed}")
    rows = [(*(rng.random() for _ in range(4)), tuple(rng.random() for _ in MEN), {c: gumbel(rng) for c in CHOICES},
             [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
            for _ in range(PAST + WAIT + LOOKING + 1 + AFTER)]
    return play(rows, n, params["who"], params.get("share", 1.0))
