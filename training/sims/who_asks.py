"""Johnny says nothing. Who notices, who asks, and whom does he tell first?

Round 46's world (sims/one_johnny.py): GPT's couple at home, the chain and the crash at work, one
Johnny. There he either told Marie at once or never. Here nobody decides that for him. Marie, Ilya and
the Newscaster each see only their own side of him, and ask when it troubles them.

What makes each of them ask:

- Marie, on an evening when she no longer takes him at his word.
- Ilya, who looks over his shoulder every "meets" pieces of work, when Johnny held back at least half.
- The Newscaster, as often, because the crash is his story. He needs no other sign.

When it troubles them they ask with chance "asks". Johnny opens up with chance "opens" / (1 + the hurt
he carries about himself): shame closes him. Once he has told one of them he can still be asked by the
others.

What follows is as in round 45. Hearing it hurts, on top of what each already carried about him. Marie
sees the earlier absences differently ("knowing"), and while she has faith in him she eases him. Ilya
eases him less and works findings through with him. The Newscaster eases him a little and keeps it to
himself, unless it makes him turn away: then he airs it, and stays away.

NUMBERS and the reasons for asking are our assumptions, not canon.
"""

import math
import random

from . import at_work, good_word, one_johnny, round24
from .good_word import key
from .one_johnny import (
    AFTER,
    CHOICES,
    EDGE,
    LOOKING,
    PAST,
    WAIT,
    Home,
    Work,
    new_couples,
    tally,
)
from .telling import NUMBERS as TELLING
from .telling import PEOPLE
from .the_chain import ACTS, LINKS, gumbel

FRIENDS = ("marie", "ilya", "newscaster")
NUMBERS = {
    **one_johnny.NUMBERS,
    "scrutiny": TELLING["scrutiny"],
    "public_shame": TELLING["public_shame"],
    "meets": 10,
    "asks": 0.50,
    "opens": 0.50,
}


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


def play(findings, evenings, n, asking, learned, already, luck):
    n = dict(n)
    work, home = Work(n), Home(n, learned)
    hurts = {who: a * n["limit"] for who, a in zip(FRIENDS[1:], already, strict=True)}
    told, aired = {}, None
    every, meets, crash, found = int(n["findings"]), int(n["meets"]), None, None
    at_work_, at_home, recent = [], [], []

    def ask(who, i):
        asks, opens = luck[i][who]
        if who not in asking or who in told or asks >= n["asks"] or opens >= n["opens"] / (1 + work.his_hurt):
            return
        told[who] = i - found
        if who == "marie":
            home.carried *= n["knowing"]
            home.is_told()
        else:
            hurts[who] += n["sensitivity"] * at_work.SURE * PEOPLE[who]["touches"]

    for i, draws in enumerate(findings):
        if crash is None and i == PAST + WAIT:
            crash = i - 1
        if crash is not None and found is None:
            fear = n["stakes"] * (1 - at_work.SURE)
            if draws[4] < 1 - math.exp(-n["looks"] * fear) or i - crash > LOOKING:
                found = i
                work.finds_the_line()
        if found is not None and i == found + AFTER:
            break
        got = work.finding(draws)
        if found is None:
            if crash is None and i >= PAST and got["crash"]:
                crash = i
            if evenings and i % every == every - 1:
                home.evening(evenings[(i // every) % len(evenings)])
            continue

        at_work_.append(got)
        recent = (recent + [got["held"]])[-meets:]
        if home.told and home.has_faith():
            work.his_hurt *= PEOPLE["marie"]["comfort"]
        if "ilya" in told:
            hurts["ilya"] *= n["time"]
            if hurts["ilya"] < n["limit"]:
                work.his_hurt *= PEOPLE["ilya"]["comfort"]
                if got["held"] and luck[i]["helps"] < PEOPLE["ilya"]["helps"]:
                    read_it_right = draws[2] >= n["misreads"]
                    sure = at_work.SURE if work.trusts_himself() else work.judged[0] / sum(work.judged)
                    tally(work.judged, read_it_right)
                    work.his_hurt = (work.his_hurt * n["eases"] if read_it_right
                                     else work.his_hurt + n["self_sensitivity"] * sure)
        if "newscaster" in told and aired is None:
            if hurts["newscaster"] < n["limit"]:
                work.his_hurt *= PEOPLE["newscaster"]["comfort"]
            else:
                aired = i - found
                n["blame"] *= n["scrutiny"]
                blow = n["self_sensitivity"] * at_work.SURE * n["stakes"] / NUMBERS["blame"]
                work.his_hurt += n["public_shame"] * blow
                for who in work.carried:
                    work.carried[who] = max(work.carried[who], n["limit"]) + n["sensitivity"] * at_work.SURE

        if evenings and i % every == every - 1:
            commitment = max(0.0, 1 - work.his_hurt / n["his_limit"])
            night = home.evening(evenings[(i // every) % len(evenings)], commitment)
            at_home.append(night)
            work.his_hurt = work.his_hurt * n["eases"] if night["shared"] else work.his_hurt + night["his_hurt"]
            if not home.has_faith():
                ask("marie", i)
        if (i - found) % meets == meets - 1:
            if sum(recent) >= meets / 2:
                ask("ilya", i)
            ask("newscaster", i)

    def rate(rows, name):
        return 100 * sum(row[name] for row in rows) / max(1, len(rows))

    # Two can hear it on the same day. Marie asks before Ilya, and Ilya before the Newscaster.
    first = min(told, key=lambda who: (told[who], FRIENDS.index(who)), default=None)
    return {
        "told": 100.0 * bool(told),
        "told_after": float(min(told.values(), default=AFTER)),
        **{f"first_{who}": 100.0 * (first == who) for who in FRIENDS},
        "aired": 100.0 * (aired is not None),
        "lost_faith": 100 - rate(at_work_, "faith"),
        "held_late": rate(at_work_[-EDGE:], "held"),
        "used": rate(at_work_, "used"),
        "harm": rate(at_work_, "harm"),
        "marie_value": rate(at_home, "value"),
        "marie_faith": rate(at_home, "faith"),
        "marie_faith_late": rate(at_home[-8:], "faith"),
        "shared": rate(at_home, "shared"),
        "no_crash": float(crash == PAST + WAIT - 1),
        "no_evenings": float(not evenings),
    }


def run(params, seed):
    state = params["state"]
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    rng = random.Random(f"who-asks/{seed}")
    size = range(PAST + WAIT + LOOKING + 1 + AFTER)
    findings = [(*(rng.random() for _ in range(5)), {c: gumbel(rng) for c in CHOICES},
                 [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS]) for _ in size]
    luck = [{"helps": rng.random(), **{who: (rng.random(), rng.random()) for who in FRIENDS}} for _ in size]
    already = (rng.random(), rng.random())
    _, _, evenings = good_word.invitations(
        seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    learned = state["lessons"][key(["sensitivity", n["sensitivity"]])]
    return play(findings, list(evenings), n, params["asking"], learned, already, luck)
