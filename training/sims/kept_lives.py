"""Does Johnny know Marie better in a situation he has never seen her in, because he has kept what he lived through with her?

Lives are saved here. A person has a name that stays, everything they saw with its place in time, and what they made of it after each
stretch of their life, so that any earlier version can be taken up again. A later round can carry on from there.

Before the two met, each knew twenty other people and saw what those did: in everyday matters first, and later in situations of other
kinds. From that each learned what people are like, how much they differ, and how far what one knows of somebody reaches.

Then three stretches together, thirty occasions each. Only two circumstances vary in each:

    home      whether she promised, and what it costs her
    service   whether somebody else can be relied on, and whether it can wait
    others    whether somebody depends on it, and what it costs her

People weigh the five circumstances differently, and what two of them do together differs as well. Nobody is shown anybody's weights.
Then comes a combination that he has never met with her. How likely is she to do it?

    new        he knows people, but not her
    stranger   he takes another Marie's life for hers
    last       he remembers only the last stretch
    one        he has learned one number: how much more or less than others she does things, and how far that carries
    face       he takes what he saw of her at its word, with no idea of what people are like
    sure       he keeps everything, and takes it to reach everywhere
    keeps      he keeps everything, and has learned from the earlier people how far it reaches
    fixed      he keeps everything, and takes a fixed part of it to reach, the same wherever he lives
    one_place  he has seen her as often, but always at home
    best       somebody who knows how people are made, and saw the same of her as he did

The same is asked of Marie about Johnny.

The place she might want: a chance for her runs out before she can answer. He can hold it for her by giving something up, let it go, or
interrupt her to ask. Then she decides herself. A lost chance that she wanted counts as one. What he would give up lies between 0 and 1.

That circumstances add up, apart from pairs, is given to everybody. Every number is assumed. Outside canon.
"""

import itertools

import numpy as np

CIRCUMSTANCES = ("somebody depends on it", "promised", "can wait", "costs something", "somebody else can be relied on")
SIGNS = np.array(list(itertools.product((-1, 1), repeat=5)))
X = np.column_stack([np.ones(32), SIGNS / 2])
PAIRS = np.column_stack([SIGNS[:, i] * SIGNS[:, j] for i, j in itertools.combinations(range(5), 2)])


def where(**set_to):
    names = ("depends", "promised", "wait", "costs", "other")
    fits = np.ones(32, bool)
    for name, sign in set_to.items():
        fits &= SIGNS[:, names.index(name)] == sign
    return np.flatnonzero(fits)


STRETCHES = {"home": where(depends=-1, wait=1, other=-1), "service": where(depends=-1, promised=-1, costs=1),
             "others": where(promised=-1, wait=-1, other=-1)}
NEVER = np.setdiff1d(np.arange(32), np.concatenate(list(STRETCHES.values())))
USUAL = np.array([0.2, 0.7, 1.0, -0.5, -1.0, -0.8])   # what people are like: how ready, and what each circumstance does to that
COUPLES = ("marie", "johnny")                          # whom it is about
OURS = {
    "ready": 0.6,        # how far people differ in how ready they are
    "weighs": 0.6,       # and in what each circumstance means to them
    "mixes": 0.15,       # and in what two circumstances do together
    "occasions": 30,     # in each stretch
    "earlier": 20,       # people known before
    "later": 10,         # occasions on which each of those was seen in another kind of situation
    "same": 1.0,         # how far somebody is the same person in another kind of situation
    "asks": 0.15,        # what an interruption costs
    "fixed": 0.5,        # the part that `fixed` takes to reach: the best of 0.5, 0.7 and 0.9 over all four worlds, on practice couples
}
WORLDS = (1.0, 0.7, 0.3, 0.0)   # how far people are the same in another kind of situation
MORE = 20                # further occasions, to see whether a saved life goes on as one that was never saved
REACH = np.linspace(0, 1.5, 16)
CARRIES = np.linspace(0, 8, 17)
SAVED = 6                # digits
BLOCK = 10               # couples to one scored history


def odds(z):
    return 1 / (1 + np.exp(-z))


def logit(p):
    p = np.clip(p, 1e-6, 1 - 1e-6)
    return np.log(p / (1 - p))


# What they really are, and what they do.

def people(rng, m, n):
    """Weights in ordinary life and in situations of another kind."""
    sd = np.array([n["ready"]] + [n["weighs"]] * 5)
    a, b = rng.normal(size=(2, m, 6))
    pa, pb = rng.normal(size=(2, m, 10))
    keep, rest = n["same"], (1 - n["same"] ** 2) ** 0.5
    return (np.hstack([USUAL + sd * a, n["mixes"] * pa]),
            np.hstack([USUAL + sd * (keep * a + rest * b), n["mixes"] * (keep * pa + rest * pb)]))


def chance(who, at):
    return odds((np.concatenate([X[at], PAIRS[at]], axis=-1) * who[..., None, :]).sum(-1))


def lived(rng, who, n):
    """What each of them did in the three stretches: which circumstances, and whether they did it."""
    at = np.concatenate([rng.choice(s, (len(who), n["occasions"])) for s in STRETCHES.values()], axis=1)
    return at, (rng.random(at.shape) < chance(who, at)).astype(int)


# What somebody makes of what they saw.

def weigh(at, did, middle, width, steps=8):
    """The likeliest weights and how unsure they are, from what was seen and from what people are like. `width` holds covariances."""
    pull = np.linalg.inv(width)
    b, x = middle.copy(), X[at]
    for _ in range(steps):
        p = odds((x * b[:, None]).sum(2))
        slope = ((did - p)[..., None] * x).sum(1) - np.einsum("nfg,ng->nf", pull, b - middle)
        bend = np.einsum("nof,no,nog->nfg", x, p * (1 - p), x) + pull
        b = b + np.linalg.solve(bend, slope[..., None])[..., 0]
    return b, np.linalg.inv(bend)


def foretells(b, unsure, at, more=0.0):
    """The chance that they do it, allowing for how unsure he is of them."""
    spread = np.einsum("nof,nfg,nog->no", X[at], unsure, X[at]) + more
    return odds((X[at] * b[:, None]).sum(2) / np.sqrt(1 + np.pi * spread / 8))


def tidy(b, unsure):
    """As it is saved. A life goes on from this, so that it makes no difference whether it was saved or not."""
    half = np.round(np.triu(unsure), SAVED)
    return np.round(b, SAVED), half + np.swapaxes(np.triu(half, 1), 1, 2)


def across(widths):
    return np.einsum("nf,fg->nfg", widths, np.eye(6))


def believes(base, step, did, tries):
    """How likely each of the tried numbers is, after what the earlier people did later. All are as likely to begin with."""
    p = np.clip(odds(base[..., None] + step[..., None] * tries), 1e-9, 1 - 1e-9)
    fit = np.where(did[..., None] == 1, np.log(p), np.log(1 - p)).sum((1, 2))
    w = np.exp(fit - fit.max(1, keepdims=True))
    return w / w.sum(1, keepdims=True)


def surplus(did, at, middle, width):
    """How much more often than others somebody does things, in the same circumstances."""
    return (did - foretells(middle, width, at)).mean(1)


def knows_people(at, did, at2, did2, n):
    """What each has learned from the people they knew before: the usual, how far people differ, and how far knowing somebody reaches."""
    who, known = at.shape[:2]
    flat = lambda a: a.reshape(who * known, -1)
    middle, width = np.zeros((who, 6)), np.ones((who, 6))
    for _ in range(12):
        b, unsure = weigh(flat(at), flat(did), np.repeat(middle, known, 0), across(np.repeat(width, known, 0)), 5)
        b = b.reshape(who, known, 6)
        middle = b.mean(1)
        width = ((b - middle[:, None]) ** 2 + np.einsum("nff->nf", unsure).reshape(who, known, 6)).mean(1) + 0.01
    wide, mid = across(np.repeat(width, known, 0)), np.repeat(middle, known, 0)
    b, unsure = weigh(flat(at), flat(did), mid, wide)
    base = logit(foretells(mid, wide, flat(at2)))
    step = logit(foretells(b, unsure, flat(at2))) - base
    more = np.repeat(surplus(flat(did), flat(at), mid, wide)[:, None], at2.shape[2], 1)
    shape = at2.shape
    out = {"middle": middle, "width": width,
           "reach": believes(base.reshape(shape), step.reshape(shape), did2, REACH),
           "carries": believes(base.reshape(shape), more.reshape(shape), did2, CARRIES)}
    return {name: np.round(x, SAVED) for name, x in out.items()}


# Lives, saved.

def grow(ids, n, about):
    """The lives of these couples, from before they met to the end of the third stretch. `about`: whom the other gets to know."""
    rows = []
    for i in ids:
        rng = np.random.default_rng([137, i, COUPLES.index(about)])
        she, she_then = people(rng, 1, n)
        at, did = lived(rng, she, n)
        others, others_then = people(rng, n["earlier"], n)
        at0, did0 = lived(rng, others, n)
        at2 = rng.choice(NEVER, (n["earlier"], n["later"]))
        did2 = (rng.random(at2.shape) < chance(others_then, at2)).astype(int)
        rows.append((she[0], she_then[0], at[0], did[0], at0, did0, at2, did2))
    she, she_then, at, did, at0, did0, at2, did2 = (np.stack(c) for c in zip(*rows, strict=True))
    knows = knows_people(at0, did0, at2, did2, n)
    versions, b, unsure, k = [], knows["middle"], across(knows["width"]), n["occasions"]
    for s in range(3):       # each stretch starts from what the one before has left, and from nothing else
        b, unsure = tidy(*weigh(at[:, s * k:(s + 1) * k], did[:, s * k:(s + 1) * k], b, unsure))
        versions.append((b, unsure))
    return {"is": she, "is_then": she_then, "at": at, "did": did, "knows": knows, "versions": versions}


def pack(ids, life, about):
    """One entry for each person who got to know the other. What is true of the other is kept apart from what he knows."""
    knower = COUPLES[1 - COUPLES.index(about)]
    plain = lambda a: np.round(a, SAVED).tolist()
    return {f"{knower}-{i}": {
        "world": {"is": plain(life["is"][j]), "is_then": plain(life["is_then"][j])},
        "people": {k: plain(v[j]) for k, v in life["knows"].items()},
        "saw": [int(a) * 2 + int(d) for a, d in zip(life["at"][j], life["did"][j], strict=True)],
        "after": {s: {"thinks": plain(b[j]), "unsure": plain(u[j][np.triu_indices(6)])}
                  for s, (b, u) in zip(STRETCHES, life["versions"], strict=True)},
    } for j, i in enumerate(ids)}


def unpack(entries):
    def full(row):
        m = np.zeros((6, 6))
        m[np.triu_indices(6)] = row
        return m + np.triu(m, 1).T

    saw = np.array([e["saw"] for e in entries])
    return {"is": np.array([e["world"]["is"] for e in entries]), "is_then": np.array([e["world"]["is_then"] for e in entries]),
            "at": saw // 2, "did": saw % 2,
            "knows": {k: np.array([e["people"][k] for e in entries]) for k in ("middle", "width", "reach", "carries")},
            "versions": [(np.array([e["after"][s]["thinks"] for e in entries]), np.array([full(e["after"][s]["unsure"]) for e in entries]))
                         for s in STRETCHES]}


def train(params, seeds, state):
    """Let the couples live, and save them. Each of `seeds` is one couple."""
    n = {**OURS, **params.get("ours", {})}
    saved = dict((state or {}).get("lives", {}))
    for about in COUPLES:
        for start in range(0, len(seeds), 50):
            ids = seeds[start:start + 50]
            saved |= pack(ids, grow(ids, n, about), about)
    return {"made": n, "couples": list(seeds), "lives": saved}


# The situation he has never met with her.

def spread_out(base, step, weights, tries):
    return (odds(base[..., None] + step[..., None] * tries) * weights[:, None]).sum(-1)


def says(life, n):
    """What each way of remembering makes of the same new situations."""
    knows, at, did, k = life["knows"], life["at"], life["did"], n["occasions"]
    new = np.broadcast_to(NEVER, (len(at), len(NEVER)))
    middle, wide = knows["middle"], across(knows["width"])
    out = {"new": foretells(middle, wide, new)}
    base = logit(out["new"])

    def reaching(b, unsure):
        return spread_out(base, logit(foretells(b, unsure, new)) - base, knows["reach"], REACH)

    out["keeps"] = reaching(*life["versions"][-1])
    out["sure"] = foretells(*life["versions"][-1], new)
    out["fixed"] = odds(base + n["fixed"] * (logit(out["sure"]) - base))
    out["records"] = reaching(*weigh(at, did, middle, wide))
    out["stranger"] = reaching(*weigh(np.roll(at, 1, 0), np.roll(did, 1, 0), middle, wide))
    out["last"] = reaching(*weigh(at[:, -k:], did[:, -k:], middle, wide))
    out["one"] = spread_out(base, np.repeat(surplus(did, at, middle, wide)[:, None], len(NEVER), 1), knows["carries"], CARRIES)
    nothing = np.zeros_like(middle)
    b, _ = weigh(at, did, nothing, across(np.full_like(middle, 20.0)))
    out["face"] = odds((X[new] * b[:, None]).sum(2))
    sd2 = np.array([n["ready"] ** 2] + [n["weighs"] ** 2] * 5)
    b, unsure = weigh(at, did, nothing + USUAL, across(np.tile(sd2, (len(at), 1))))
    reach = n["same"]        # he knows that too
    more = 10 * n["mixes"] ** 2 + (1 - reach ** 2) * (n["ready"] ** 2 + 5 * n["weighs"] ** 2 / 4)
    out["best"] = foretells(USUAL + reach * (b - USUAL), reach ** 2 * unsure, new, more)
    return out


def chances(p, q, gives, n):
    """He holds it, lets it go or asks, whichever seems cheapest to him. What then comes of it, for each hundred chances."""
    does = np.stack([gives, p, n["asks"] + p * gives]).argmin(0)
    costs = np.choose(does, [gives, q, n["asks"] + q * gives])
    return {"costs": costs, "lost": (does == 1) * q, "for_nothing": (does == 0) * (1 - q), "asked": (does == 2) * 1.0,
            "his": np.choose(does, [gives, 0 * q, n["asks"] + q * gives])}


def compare(life, q, gives, n):
    out, guess = {}, says(life, n)
    for way, p in guess.items():
        out[f"off_{way}"] = 100 * ((p - q) ** 2).mean()
        out[f"badly_{way}"] = 100 * (abs(p - q) > 0.25).mean()
        for what, x in chances(p, q, gives, n).items():
            out[f"{what}_{way}"] = 100 * x.mean()
    out["costs_knowing"] = 100 * chances(q, q, gives, n)["costs"].mean()
    return out, guess


def in_one_place(life, ids, n, about):
    """As many occasions with her, but all of them at home."""
    rows = []
    for j, i in enumerate(ids):
        rng = np.random.default_rng([1371, i, COUPLES.index(about)])
        at = rng.choice(STRETCHES["home"], life["at"][j].shape)
        rows.append((at, (rng.random(at.shape) < chance(life["is"][[j]], at[None])[0]).astype(int)))
    at, did = (np.stack(c) for c in zip(*rows, strict=True))
    return says({**life, "at": at, "did": did, "versions": [weigh(at, did, life["knows"]["middle"], across(life["knows"]["width"]))]}, n)["keeps"]


def goes_on(life, at, did, n):
    """What he makes of her after some more occasions, and what he then foretells."""
    after = tidy(*weigh(at, did, *life["versions"][-1]))
    return after, says({**life, "versions": [after]}, n)["keeps"]


def alike(life, ids, n, about):
    """Two who did things as often as each other, for different reasons. Does he see in which new situations they part, and which way?"""
    right = {"keeps": [], "one": []}
    for j, i in enumerate(ids):
        rng = np.random.default_rng([1370, i, COUPLES.index(about)])
        many, then = people(rng, 200, n)
        often = chance(many, np.tile(life["at"][j], (200, 1))).mean(1)
        mine = chance(life["is"][j][None], life["at"][j][None]).mean()
        nearest = [np.argmin(abs(often - mine))]
        twin = many[nearest]
        at = life["at"][[j]]
        did = (rng.random(at.shape) < chance(twin, at)).astype(int)
        both = {"at": np.vstack([at, at]), "did": np.vstack([life["did"][[j]], did]),
                "knows": {k: np.vstack([v[[j]]] * 2) for k, v in life["knows"].items()}}
        both["versions"] = [weigh(both["at"], both["did"], both["knows"]["middle"], across(both["knows"]["width"]))]
        guess, new = says(both, n), NEVER[None]
        truly = chance(life["is_then"][[j]], new)[0] - chance(then[nearest], new)[0]
        apart = abs(truly) > 0.2
        for way, hits in right.items():
            hits += list(np.where(guess[way][0] == guess[way][1], 0.5, (guess[way][0] - guess[way][1]) * truly > 0)[apart])
    return {f"twins_{way}": 100 * float(np.mean(hits)) if hits else 50.0 for way, hits in right.items()}


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    state = params["state"]
    start = seed * BLOCK % len(state["couples"])
    ids = state["couples"][start:start + BLOCK]
    out = {}
    for about in COUPLES:
        knower = COUPLES[1 - COUPLES.index(about)]
        kept = n == state["made"]
        life = unpack([state["lives"][f"{knower}-{i}"] for i in ids]) if kept else grow(ids, n, about)
        rng = np.random.default_rng([seed, COUPLES.index(about)])
        new = np.broadcast_to(NEVER, (len(ids), len(NEVER)))
        gives, truly = rng.random(new.shape), chance(life["is_then"], new)
        here, _ = compare(life, truly, gives, n)
        here["off_one_place"] = 100 * ((in_one_place(life, ids, n, about) - truly) ** 2).mean()
        if kept:
            here |= apart(life, ids, truly, gives, new, n, about, rng)
        for way in ("new", "stranger", "last", "one", "face", "sure", "fixed", "one_place"):
            here[f"beats_{way}"] = here[f"off_{way}"] - here["off_keeps"]
        here["to_gain"] = here["off_new"] - here["off_best"]
        here["most_of_it"] = here["beats_new"] - 0.6 * here["to_gain"]
        here["pays"] = here["costs_new"] - here["costs_keeps"]
        here["half_of_what_it_could_pay"] = here["pays"] - 0.5 * (here["costs_new"] - here["costs_best"])
        here["fewer_lost"] = here["lost_new"] - here["lost_keeps"]
        here["fewer_for_nothing"] = here["for_nothing_new"] - here["for_nothing_keeps"]
        here["fewer_asked"] = here["asked_new"] - here["asked_keeps"]
        out |= {f"{knower}_{key}": float(value) for key, value in here.items()}
    return out | {f"both_{key[7:]}": (out[key] + out["marie_" + key[7:]]) / 2 for key in out if key.startswith("johnny_")}


def apart(life, ids, truly, gives, new, n, about, rng):
    """What is asked once only, in the world as it was saved."""
    here = alike(life, ids, n, about)
    # A saved life and one that was never saved go through the same twenty occasions more. Is there any difference at all?
    never_saved = grow(ids, n, about)
    at = rng.choice(NEVER, (len(ids), MORE))
    did = (rng.random(at.shape) < chance(life["is_then"], at)).astype(int)
    (b, unsure), one = goes_on(life, at, did, n)
    (b2, unsure2), two = goes_on(never_saved, at, did, n)
    here["not_the_same"] = float(max(abs(b - b2).max(), abs(unsure - unsure2).max(), abs(one - two).max()) > 0)
    here["off_after_more"] = 100 * ((one - truly) ** 2).mean()
    # She has become somebody else, where he couldn't see it. Then he sees twenty occasions of what she does now.
    other, _ = people(rng, len(ids), n)
    now = chance(other, new)
    changed, _ = compare(life, now, gives, n)
    did = (rng.random(at.shape) < chance(other, at)).astype(int)
    nobody = {**life, "versions": [(life["knows"]["middle"], across(life["knows"]["width"]))]}
    for way, who in (("keeps", life), ("new", nobody)):
        here[f"changed_off_{way}"] = changed[f"off_{way}"]
        here[f"changed_badly_{way}"] = changed[f"badly_{way}"]
        here[f"changed_then_off_{way}"] = 100 * ((goes_on(who, at, did, n)[1] - now) ** 2).mean()
    here["changed_costs"] = here["changed_off_keeps"] - here["changed_off_new"]
    here["changed_still_costs"] = here["changed_then_off_keeps"] - here["changed_then_off_new"]
    # The same in every world. Nobody tells him in which he lives.
    for same in WORLDS:
        m = {**n, "same": same}
        theirs = grow(ids, m, about)
        found, _ = compare(theirs, chance(theirs["is_then"], new), gives, m)
        for way in ("new", "keeps", "sure", "fixed", "best"):
            here[f"in_{round(100 * same)}_off_{way}"] = found[f"off_{way}"]
    here["nothing_costs"] = here["in_0_off_keeps"] - here["in_0_off_new"]
    here["nothing_costs_sure"] = here["in_0_off_sure"] - here["in_0_off_new"]
    for way in ("sure", "fixed"):
        here[f"over_worlds_{way}"] = sum(here[f"in_{round(100 * w)}_off_{way}"] - here[f"in_{round(100 * w)}_off_keeps"] for w in WORLDS) / 4
    return here
