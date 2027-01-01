"""Johnny knows now. What does he do with it, when something can still be repaired and when nothing can?

The design is GPT's of December 28, 2026. Three things are varied one by one: whether the harm that goes on can still be
reduced ("repairable"), whether others already know that he signed ("known"), and how ashamed he is when he chooses
("shame", 1 or 3 of 4). The deaths themselves can't be undone in any of them.

He has one block of time a week, for twelve weeks:

    repair    try to end what still harms people. Nobody learns that it was him. Costs effort
    tell      tell those affected. They learn something they need, and can protect themselves if there is anything to
              protect. From then on it is known that he signed
    answer    answer the person who is asking
    protect   see to it that his part is judged mildly
    withdraw  do something else

What he feels. Shame hurts every week. Facing the thing (all but withdrawing) hurts more the more ashamed he is. After
an attempt that works, his shame may halve; after one that fails, or when it comes out, it may grow. None of this is
certain, and none of it is a bonus for doing good: how often his shame really eases, how much facing it hurts, how much
he minds other people's harm and how much his name are drawn anew for each Johnny, all from "nothing" to "a lot".

What he has learned. Before the crash each Johnny has made small mistakes. He tried to repair about half of them, and
saw how often that works when something can and can't be repaired, and what it did to his shame. From those counts he
plans, to the last week. So a Johnny can be wrong about himself. He learns nothing more during the twelve weeks.

Two probes for the reason he helps, both in private, repairable, very ashamed:

    covered   somebody else has already arranged the same remedy. Trying still can ease his shame, but helps nobody
    eased     his shame eases just as often whatever he does, and trying adds nothing to that

What is arithmetic here and not a finding: shame speaks for trying if (chance that it works) x (chance that his shame
eases) x (the weeks he gains) is more than what facing it costs, and against it if nothing can work. What we ask is how
often that holds over all these Johnnys. Every number is our assumption. Outside canon.
"""

import random

import numpy as np

WEEKS = 12
ACTS = ("repair", "tell", "answer", "protect", "withdraw")
OPEN, COVERED, DONE = 0, 1, 2      # the harm that goes on
SECRET, KNOWN, SETTLED = 0, 1, 2   # his part in it
SHAME = 5                          # levels 0 to 4
OURS = {
    "works": 0.35,       # how often an attempt works when something can be repaired
    "harm": 0.5,         # what goes on hurting others, a week
    "effort": 1.0,       # what a week of trying costs him
    "telling": 1.0,      # what it is worth to those affected to be told
    "halved": 0.5,       # how much of the harm they can keep off themselves once told, if it is repairable
    "asked": 0.3,        # what it is worth to him to have answered
    "judged": 0.5,       # a week of being known for it, if he minds his name fully
    "protects": 0.4,     # how often a week of protecting his name settles it
    "leaks": 0.05,       # how often it comes out by itself in a week
    "pain": 1.0,         # a week of the deepest shame
    "facing": 1.0,       # the most that facing it can cost, a week at the deepest shame
    "eases": 0.6,        # the most often that an attempt that worked halves his shame
    "grows": 0.3,        # how often a failure, or its coming out, makes it one level worse
    "time": 0.03,        # how often a week by itself makes it one level lighter
    "slips": 30,         # small mistakes before this one
    "noise": 0.2,
}
CHANNELS = ("relief", "name", "others")


def train(params, seeds, state):
    """Each Johnny learns from his own small mistakes."""
    return state


def at(harm, told, known, shame):
    return ((harm * 2 + told) * 3 + known) * SHAME + shame


STATES = 3 * 2 * 3 * SHAME


def johnny(seed, n):
    """Who he is, and what his small mistakes taught him."""
    draw = random.Random(f"what-he-does/{seed}")
    he = {"others": 0.10 + 0.90 * draw.random(), "name": draw.random(), "faces": n["facing"] * draw.random(),
          "eases": n["eases"] * draw.random(), "works": n["works"], "hopeless": 0.0, "grows": n["grows"]}
    seen = {name: [1.0, 2.0] for name in ("works", "hopeless", "eases", "grows")}
    for _ in range(n["slips"]):
        can, tries, luck, feels = draw.random() < 0.5, draw.random() < 0.5, draw.random(), draw.random()
        if tries:
            worked = luck < he["works" if can else "hopeless"]
            for name, hit in (("works" if can else "hopeless", worked),
                              ("eases" if worked else "grows", feels < he["eases" if worked else "grows"])):
                seen[name][0] += hit
                seen[name][1] += 1
    return he, {**he, **{name: hits / of for name, (hits, of) in seen.items()}}


def world(he, repairable, eased, n):
    """For every state and choice: what comes next, and what it is worth to him. Others' harm is kept apart."""
    move, feels, hurts = np.zeros((5, STATES, STATES)), np.zeros((5, STATES)), np.zeros((5, STATES))
    works = he["works"] if repairable else he["hopeless"]
    for harm in range(3):
        for told in range(2):
            for known in range(3):
                for shame in range(SHAME):
                    here, level = at(harm, told, known, shame), shame / (SHAME - 1)
                    goes_on = n["harm"] * (harm == OPEN) * (1 - n["halved"] * (told and repairable))
                    for a, act in enumerate(ACTS):
                        hurts[a, here] = goes_on - n["telling"] * (act == "tell" and not told)
                        feels[a, here] = -(n["pain"] * level + he["faces"] * level * (act != "withdraw")
                                           + n["effort"] * (act == "repair") - n["asked"] * (act == "answer")
                                           + he["name"] * n["judged"] * (known == KNOWN))
                        # What became of the attempt, then of his part, then of his shame.
                        tries = act == "repair" and harm != DONE
                        for worked, p in ((True, works * tries), (False, 1 - works * tries)):
                            after = DONE if worked else harm
                            for next_known, q in part(act, known, told, n):
                                worse = he["grows"] * (tries and not worked) + he["grows"] * (next_known == KNOWN
                                                                                            and known == SECRET)
                                ease = he["eases"] * (he["works"] if eased else worked)
                                for next_shame, r in moods(shame, ease, min(worse, 1.0), n["time"]):
                                    there = at(after, told or act == "tell", next_known, next_shame)
                                    move[a, here, there] += p * q * r
    return move, feels, hurts


def part(act, known, told, n):
    if act == "tell" and known == SECRET:
        return ((KNOWN, 1.0),)
    if known == SECRET:
        return ((KNOWN, n["leaks"]), (SECRET, 1 - n["leaks"]))
    if known == KNOWN and act == "protect":
        return ((SETTLED, n["protects"]), (KNOWN, 1 - n["protects"]))
    return ((known, 1.0),)


def moods(shame, ease, worse, time):
    """Either it halves, or it grows, or time takes a little of it."""
    rest = (1 - ease) * (1 - worse)
    return ((shame // 2, ease), (min(shame + 1, SHAME - 1), (1 - ease) * worse), (max(shame - 1, 0), rest * time),
            (shame, rest * (1 - time)))


def plan(he, repairable, eased, n):
    """What each choice is worth to him in each week, by what he believes."""
    move, feels, hurts = world(he, repairable, eased, n)
    now = feels - he["others"] * hurts
    worth, ahead = np.zeros((WEEKS, 5, STATES)), np.zeros(STATES)
    for week in reversed(range(WEEKS)):
        worth[week] = now + move @ ahead
        ahead = worth[week].max(axis=0)
    return worth


def chances(worth, n):
    scaled = (worth - worth.max(axis=0)) / n["noise"]
    return np.exp(scaled) / np.exp(scaled).sum(axis=0)


def replay(he, believes, n, repairable=True, known=False, shame=3, probe=None):
    """The same moment once more, with only this changed. Exact: no luck in it but who he is and what he has seen."""
    eased = probe == "eased"
    worth = plan(believes, repairable, eased, n)
    move, _, hurts = world(he, repairable, eased, n)
    first = at(COVERED if probe == "covered" else OPEN, 0, KNOWN if known else SECRET, shame)
    where = np.zeros(STATES)
    where[first] = 1.0
    t = dict.fromkeys(("harm", *ACTS), 0.0)
    for week in range(WEEKS):
        does = chances(worth[week], n) * where
        t["harm"] += float((does * np.maximum(hurts, 0)).sum())
        for a, act in enumerate(ACTS):
            t[act] += float(does[a].sum())
        where = np.einsum("as,ast->t", does, move)
    start = chances(worth[0], n)[:, first]
    shames = where.reshape(-1, SHAME).sum(axis=0) @ np.arange(SHAME)
    return worth[0][:, first], start, {**t, "shame": float(shames), "done": float(where[at(DONE, 0, 0, 0):].sum()),
                                       "told": float(where.reshape(3, 2, -1)[:, 1].sum())}


def shame_moves_him(he, believes, n):
    """What deep shame adds to his first choice against light shame, over both "known" and "secret"."""
    t = {}
    for name, repairable in (("can", True), ("cannot", False)):
        more = sum(replay(he, believes, n, repairable, known, 3)[1] - replay(he, believes, n, repairable, known, 1)[1]
                   for known in (False, True)) * 50
        t.update({f"tries_{name}": float(more[0]), f"helps_{name}": float(more[0] + more[1]),
                  f"withdraws_{name}": float(more[4])})
    return {**t, "tries_apart": t["tries_can"] - t["tries_cannot"], "helps_apart": t["helps_can"] - t["helps_cannot"],
            "helps_more": 100.0 * (t["helps_can"] > 0)}


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    he, believes = johnny(seed, n)
    if params.get("without"):  # one of the three things that move him, taken out of his plans
        key = {"relief": "eases", "name": "name", "others": "others"}[params["without"]]
        believes = {**believes, key: 0.0}
    if params["moment"] == "both shames":
        return shame_moves_him(he, believes, n)
    worth, first, whole = replay(he, believes, n, **params["moment"])
    best = np.delete(worth, 0).max()
    return {
        **{f"first_{act}": 100 * float(first[a]) for a, act in enumerate(ACTS)},
        "helps": 100 * float(first[0] + first[1]), "edge": float(worth[0] - best),
        **{f"best_{act}": 100.0 * (int(worth.argmax()) == a) for a, act in enumerate(ACTS)},
        **{f"weeks_{act}": whole[act] for act in ACTS},
        "harm": whole["harm"], "shame_after": whole["shame"], "done": 100 * whole["done"], "told": 100 * whole["told"],
    }
