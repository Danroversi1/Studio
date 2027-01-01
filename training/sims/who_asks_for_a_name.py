"""Somebody asks Johnny: what did you do yourself, and who else was involved? He tells all of his own part. Does he
give the name?

Dan's choice of December 25, 2026: whether he names somebody "depends on who asks". The design is GPT's of December 28:
that has to follow from what comes of it, and not from an order of trust that we wrote down.

A name is no verdict. It is a way to somebody who may know whether the danger goes on. Who that is stays open, and so
does what they did.

Who asks, and what each of them can do with an answer. They want different things, and how much they want them is drawn
anew in every world, so nobody is the trustworthy one by our hand:

    armand      stop the systems in time, or let them run. Stopping for nothing costs him. With a name he can also let
                that person carry it, if closing the matter is worth more to him than what it does to the house
    newscaster  publish a warning or not. They won't if they aren't sure enough. Where the source can be checked in
                confidence they may still print the name. Where it can't, a story means a name
    family      protect themselves or not, if they have the means. Left without help they may go public with the name

What Johnny can see when he is asked: whether this person has the evidence already ("has"), whether anything can still
be prevented ("open"), whether the source could be checked in confidence ("quiet"), whether the family has the means
("means"). He can't see what they want.

What he has learned. From earlier questions by each of the three, about other things, he remembers what came of a name
and of no name: was harm prevented, was somebody exposed. From that he estimates both for the case before him, partly
from this person, partly from what such circumstances do with anyone (a ridge regression).

What he wants, drawn anew: that others come to no harm, that the person he names comes to none, that part of the blame
moves away from him, and not to be somebody who gives names.

He is compared with a Johnny who gives everybody the same answer, and with orders of trust. Such a Johnny tells nobody,
the first in the order, the first two or all three, by the same estimates. There are six orders. "over_order1" to 6
compare him with one order for every Johnny, as if we had written it down. "over_his_order" compares him with the best
of the six for him, picked afterwards: an order that he could have learned himself.

"makes" sets what somebody wants, to see whether he answers to what that person does. "unseen": he has never met that
person in a case where a name could have helped. Every number is an assumption. Outside canon. Jacques is not in here.
"""

import itertools
import random

import numpy as np

WHO = ("armand", "newscaster", "family")
OURS = {
    "danger": 0.35,       # how likely it is that the danger goes on
    "lives": 3.0,         # what the harm weighs against one person's name in the open
    "helps": 0.7,         # how often the person named can and will say
    "alone": 0.15,        # how often they find out without a name
    "has": 0.85,          # and if they have the evidence already
    "reach": (1.0, 0.6, 0.4),   # how much harm each can prevent at most
    "exposed": 0.6,       # what being exposed does to the person named
    "shifts": 0.3,        # the most that it is worth to him if the blame moves
    "telltale": 0.10,     # the most it costs him to give any name
    "earlier": 60,        # earlier questions by each of them
    "ridge": 1.0,
    "own": 0.5,           # how freely he takes this person to differ from the others
}
CASES = [dict(zip(("open", "quiet", "means", *WHO), c, strict=True)) for c in itertools.product((0, 1), repeat=6)]


def train(params, seeds, state):
    """Each Johnny learns from the people around him."""
    return state


def people(rng):
    """What the three want. Nobody sees this."""
    u = rng.random
    return {"armand": {"gain": 0.2 + 0.8 * u(), "waste": 0.2 + 0.8 * u(), "closes": u(), "house": u()},
            "newscaster": {"gain": 0.2 + 0.8 * u(), "waste": 0.4 + 1.6 * u(), "prints": u(), "spares": u()},
            "family": {"gain": 0.2 + 0.8 * u(), "waste": 0.1 + 0.4 * u(), "anger": u(), "private": u()}}


def comes_of(who, named, case, wants, n, always=None):
    """Harm prevented, how likely the named person is exposed, and what it is worth to the one who asked."""
    knows = 1 - (1 - (n["has"] if case[who] else n["alone"])) * (1 - n["helps"] * named)
    p, w = n["danger"], wants[who]
    can = case["open"] and (who != "family" or case["means"])
    prevented = exposed = worth = 0.0
    for sure, danger, chance in ((1, 1, knows * p), (1, 0, knows * (1 - p)), (0, 1, (1 - knows) * p),
                                 (0, 0, (1 - knows) * (1 - p))):
        believes = danger if sure else p
        gain = w["gain"] * can
        shows = 0.0
        if who == "newscaster" and named and not case["quiet"]:
            shows = 0.5 * w["spares"]   # a story means a name, and that weighs on them
        acts = believes * gain - (1 - believes) * w["waste"] - shows > 0 if always is None else always
        worth += chance * acts * (danger * gain - (1 - danger) * w["waste"] - shows)
        prevented += chance * acts * danger * can * n["reach"][WHO.index(who)]
        if not named:
            continue
        if who == "armand":
            out = w["closes"] > w["house"]
            worth += chance * out * 0.3 * (w["closes"] - w["house"])
        elif who == "newscaster":
            out = acts and (not case["quiet"] or w["prints"] > w["spares"])
        else:
            out = danger and sure and not (acts and can) and w["anger"] > w["private"]
        exposed += chance * out
    return prevented, exposed, worth


def sees(who, case):
    """What of the case bears on the one who asks, the same few things for anyone."""
    has, still = case[who], case["open"] * (case["means"] if who == "family" else 1)
    return np.array([1.0, has, still, has * still, case["quiet"] * (who == "newscaster")])


def row(who, case, n):
    """Once for anyone, once for this person."""
    seen = sees(who, case)
    own = np.zeros((len(WHO), len(seen)))
    own[WHO.index(who)] = n["own"] * seen
    return np.concatenate([seen, own.ravel()])


def remembers(seed, wants, n, never=None):
    """What he takes a name to do, from earlier questions. "never": a kind of case he has not met with that person."""
    draw = random.Random(f"who-asks-for-a-name/{seed}/earlier")
    rows, got = {0: [], 1: []}, {0: [], 1: []}
    for who in WHO:
        met = 0
        while met < n["earlier"]:
            case, named = draw.choice(CASES), int(draw.random() < 0.5)
            if never and never(who, case):
                continue
            met += 1
            prevented, exposed, _ = comes_of(who, named, case, wants, n)
            reach = n["reach"][WHO.index(who)]
            rows[named].append(row(who, case, n))
            got[named].append((reach * (draw.random() < prevented / reach), float(draw.random() < exposed)))
    fits = []
    for named in (0, 1):
        x, y = np.array(rows[named]), np.array(got[named])
        fits.append(np.linalg.solve(x.T @ x + n["ridge"] * np.eye(x.shape[1]), x.T @ y))
    return fits


def weighs(he, prevented, exposed, n):
    """What a name is worth to him, by what more it prevents and whom it exposes."""
    return (he["others"] * n["lives"] * prevented - he["spares"] * n["exposed"] * exposed + he["shifts"] * exposed - he["telltale"])


def in_order(judged, true):
    """What each order of trust brings him, if he goes as far down it as he judges best."""
    brings = []
    for order in itertools.permutations(range(len(WHO))):
        far = np.concatenate([np.zeros((len(CASES), 1)), np.cumsum(judged[:, order], axis=1)], axis=1).argmax(axis=1)
        brings.append(float(sum(true[:, who] * (far > place) for place, who in enumerate(order)).mean() / len(WHO)))
    return brings


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    draw = random.Random(f"who-asks-for-a-name/{seed}")
    he = {"others": 0.1 + 0.9 * draw.random(), "spares": 0.1 + 0.9 * draw.random(),
          "shifts": n["shifts"] * draw.random(), "telltale": n["telltale"] * draw.random()}
    wants = people(draw)
    for who, set_to in params.get("makes", {}).items():
        wants[who].update(set_to)
    unseen = params.get("unseen")
    never = (lambda who, case: who == unseen and sees(who, case)[2] and not case[who]) if unseen else None
    without, with_name = remembers(seed, wants, n, never)

    true, thinks, facts = [], [], []
    for case in CASES:
        a, b, c = [], [], []
        for who in WHO:
            no, yes = comes_of(who, 0, case, wants, n), comes_of(who, 1, case, wants, n)
            seen = row(who, case, n)
            a.append(weighs(he, yes[0] - no[0], yes[1], n))
            b.append(weighs(he, *(seen @ with_name - seen @ without * [1, 0]), n))
            c.append((yes[0] - no[0], yes[1], yes[2] - no[2]))
        true.append(a)
        thinks.append(b)
        facts.append(c)
    true, thinks, facts = np.array(true), np.array(thinks), np.array(facts)

    names = thinks > 0
    his = float((true * names).mean())
    same = float((true * (thinks.mean(axis=1) > 0)[:, None]).mean())
    orders = in_order(thinks, true)
    # The same two comparisons for a Johnny who knows what everybody wants: is there anything to gain at all?
    knowing = float(np.maximum(true, 0).mean())
    has, still = (np.array([[sees(who, case)[k] for who in WHO] for case in CASES]) == 1 for k in (1, 2))
    quiet = np.array([case["quiet"] for case in CASES]) == 1

    def share(mask):
        return 100 * float(names[mask].mean())

    chosen = names[:, :, None] * facts
    alike = names[[i for i, case in enumerate(CASES) if case["open"] and case["means"] and case["quiet"]
                   and not any(case[who] for who in WHO)]]   # each of them could use it just as well
    out = {
        "person": 100 * float((alike.any(axis=1) & ~alike.all(axis=1)).mean()),
        "his": his, "over_same": his - same, "over_his_order": his - max(orders),
        **{f"over_order{i + 1}": his - brings for i, brings in enumerate(orders)},
        "knowing": knowing, "knowing_over_same": knowing - float(np.maximum(true.mean(axis=1), 0).mean()),
        "knowing_over_order": knowing - max(in_order(true, true)),
        "over_all_or_none": his - max(float(true.mean()), 0.0),
        "splits": 100 * float((names.any(axis=1) & ~names.all(axis=1)).mean()),
        "same_order": 100 * any(np.array_equal(names, np.array([[order.index(w) < k for w in range(3)]
                                for k in names.sum(axis=1)])) for order in itertools.permutations(range(3))),
        "names": 100 * float(names.mean()), "never_names": 100.0 * (not names.any()),
        "useful": share(still & ~has), "useless": share(~still | has), "useful_gap": share(still & ~has) - share(~still | has),
        "expired": share(~still), "has_it": share(still & has),
        "quiet_gap": 100 * float(names[quiet, 1].mean() - names[~quiet, 1].mean()),
        "prevents": float(chosen[..., 0].mean()), "exposes": 100 * float(chosen[..., 1].mean()),
        "serves_them": float(chosen[..., 2].mean()),
        "missed": float((facts[..., 0] * ~names).mean()),
    }
    for name in out:   # what it is worth, per hundred questions
        if name.startswith(("his", "over", "knowing")):
            out[name] *= 100
    for i, who in enumerate(WHO):
        out[f"names_{who}"] = 100 * float(names[:, i].mean())
        out[f"useful_{who}"] = 100 * float(names[(still & ~has)[:, i], i].mean())
        out[f"useless_{who}"] = 100 * float(names[(~still | has)[:, i], i].mean())
        out[f"gap_{who}"] = out[f"useful_{who}"] - out[f"useless_{who}"]
        out[f"exposes_{who}"] = 100 * float(facts[:, i, 1].mean())
        own = [np.mean([comes_of(who, 1, case, wants, n, always)[2] for case in CASES]) for always in (None, 0, 1)]
        out[f"judges_{who}"] = float(own[0] - max(own[1:]))
    return out
