"""Does a longer life teach Johnny how far what he knows of Marie reaches?

Everybody has a core. In every new stretch of life (a new job, a sick parent, another town) they are partly their core and partly somebody
the stretch makes of them. How large the core's part is, their consistency, differs from person to person. Nobody sees it.

He lives through twelve stretches with her, thirty occasions each. Before every stretch he says what she will do in it. After three, six,
nine and twelve he also foretells a stretch that never comes to pass, the same one each time. The stretches differ from her core, but her
core doesn't drift: she doesn't become somebody else over the years.

Ways of using what he knows:
    new        he knows what people are like, and nothing of her
    half       he takes half of what he knows of her to reach
    twenty     a part learned from twenty earlier people after three stretches, never changed again
    schedule   a part for everybody, learned for each length of life from other people who lived as long
    personal   a consistency of her own, from how his earlier forecasts of her came out, beginning with what is usual
    everybody  the same, but he never learns hers from her
    swapped    the same, with the consistency that he had made out for somebody else who did things about as often
    sure       all he knows reaches
    ideal      personal, told the true numbers of the world
    knowing    ideal, and told her consistency

What he learns of people (the usual, how far they differ, how consistent they are, the schedule) comes from others who are never scored.
There are ten such groups, and each block of ten couples learned from one of them.

Given to him: that circumstances add up, that people have a core and that stretches bend it. He doesn't know of the pairs of circumstances
that matter together. Every number is assumed. Outside canon.
"""

import functools

import numpy as np

from sims.kept_lives import (
    BLOCK,
    COUPLES,
    PAIRS,
    USUAL,
    X,
    across,
    foretells,
    logit,
    odds,
    weigh,
)

OURS = {
    "world": "mild",
    "ready": 0.6,        # how far people differ in how ready they are
    "weighs": 0.6,       # and in what each circumstance means to them
    "mixes": 0.15,       # and in what two circumstances do together
    "stretches": 12,
    "occasions": 30,     # in each
    "others": 100,       # people in each group he learned from
}
WORLDS = {"mild": (0.5, 0.7, 0.9), "wide": (0.0, 0.3, 0.7, 1.0), "alike": (0.7,), "nothing": (0.0,)}   # consistency, all as likely
GROUPS = 10
TRIES = np.append(np.arange(0, 1, 0.1), 0.97)    # consistencies he thinks possible
PARTS = np.linspace(0, 1.5, 31)
LOOKS = (3, 6, 9, 12)
ALL = np.arange(32)
SAVED = 4                # digits


# What they are, and what they do.

def people(rng, m, n, world):
    """Everybody's consistency, and their weights in each stretch; the last stretch is the one that never comes to pass."""
    s = n["stretches"] + 1
    sd = np.array([n["ready"]] + [n["weighs"]] * 5 + [n["mixes"]] * 10)
    r = rng.choice(WORLDS[world], m)
    core, bent = rng.normal(size=(m, 1, 16)), rng.normal(size=(m, s, 16))
    who = sd * (r[:, None, None] * core + (1 - r[:, None, None] ** 2) ** 0.5 * bent)
    who[..., :6] += USUAL
    return r, who


def chance(who, at):
    """`who`: weights, `at`: circumstances. The leading axes are the same."""
    return odds((np.concatenate([X[at], PAIRS[at]], axis=-1) * who[..., None, :]).sum(-1))


def lived(rng, who, occasions):
    at = rng.integers(0, 32, (*who.shape[:2], occasions))
    return at, (rng.random(at.shape) < chance(who, at)).astype(int)


# What he makes of a stretch, and how it is saved.

def upper(m):
    return m[..., *np.triu_indices(6)]


def full(row):
    m = np.zeros((*row.shape[:-1], 6, 6))
    m[..., *np.triu_indices(6)] = row
    return m + np.swapaxes(np.triu(m, 1), -1, -2)


def remembers(at, did, knows):
    """What one stretch says of her: how firmly (21 numbers) and which way (6), leaving out what he knew of people."""
    m = len(at)
    middle, wide = np.tile(knows["middle"], (m, 1)), across(np.tile(knows["width"], (m, 1)))
    b, unsure = weigh(at, did, middle, wide)
    sure, prior = np.linalg.inv(unsure), np.linalg.inv(wide)
    says = np.einsum("nfg,ng->nf", sure, b - middle)
    return np.round(np.hstack([upper(sure - prior), says]), SAVED)


def split(memory):
    return full(memory[..., :21]), memory[..., 21:]


def begins(m, knows):
    """What he holds of her core before the first stretch, for every consistency he thinks possible."""
    pull = np.diag(1 / knows["width"])
    return {"a": np.tile(pull, (m, len(TRIES), 1, 1)), "h": np.zeros((m, len(TRIES), 6)), "fit": np.zeros((m, len(TRIES)))}


def takes_in(mind, memory, knows, tries=TRIES):
    """One more stretch: what it says of her core, if she is this consistent, and how well it fits with that."""
    firm, says = split(memory)
    r = tries[:, None, None]
    bend = np.diag(1 / knows["width"]) / (1 - r ** 2)
    both = np.linalg.inv(firm[:, None] + bend)
    a = mind["a"] + r ** 2 * (bend - bend @ both @ bend)
    h = mind["h"] + r[..., 0] * np.einsum("rfg,nrgh,nh->nrf", bend, both, says)
    fit = mind["fit"] + 0.5 * np.einsum("nf,nrfg,ng->nr", says, both, says) + 0.5 * (np.linalg.slogdet(both)[1] + np.linalg.slogdet(bend)[1])
    return {"a": a, "h": h, "fit": fit}


def fits(mind, knows):
    """How well all of it fits with each consistency."""
    core = np.linalg.solve(mind["a"], mind["h"][..., None])[..., 0]
    whole = mind["fit"] + 0.5 * (mind["h"] * core).sum(-1) - 0.5 * np.linalg.slogdet(mind["a"])[1]
    return whole - whole.max(1, keepdims=True)


def chances(mind, knows, tries=TRIES):
    """What she will do in a new stretch, for each consistency and all circumstances."""
    m, k = mind["h"].shape[:2]
    r, wide = tries[None, :, None], np.diag(knows["width"])
    unsure = np.linalg.inv(mind["a"])
    middle = knows["middle"] + r * np.einsum("nrfg,nrg->nrf", unsure, mind["h"])
    spread = r[..., None] ** 2 * unsure + (1 - r[..., None] ** 2) * wide
    return foretells(middle.reshape(-1, 6), spread.reshape(-1, 6, 6), np.tile(ALL, (m * k, 1))).reshape(m, k, 32)


def step(memories, knows):
    """What people do as a rule, and how far all he saw of her would move him from that, if she were the same person everywhere."""
    m = len(memories)
    wide = np.diag(knows["width"])
    base = logit(foretells(knows["middle"][None], wide[None], ALL[None]))
    if memories.shape[1] == 0:
        return base, np.zeros((m, 32))
    firm, says = split(memories)
    unsure = np.linalg.inv(np.linalg.inv(wide) + firm.sum(1))
    middle = knows["middle"] + np.einsum("nfg,ng->nf", unsure, says.sum(1))
    return base, logit(foretells(middle, unsure, np.tile(ALL, (m, 1)))) - base


def weighted(prior, fit):
    w = prior * np.exp(fit)
    return w / w.sum(1, keepdims=True)


# What he learned from others.

@functools.lru_cache(maxsize=64)
def _learns(group, world, made):
    n = dict(made)
    rng = np.random.default_rng([1390, group, *(int(c) for c in world.encode())])
    _, who = people(rng, n["others"], n, world)
    at, did = lived(rng, who, n["occasions"])
    m, s, k = at.shape
    one_at, one_did = at.reshape(m * s, k), did.reshape(m * s, k)
    middle, width = np.zeros(6), np.ones(6)
    for _ in range(15):          # every stretch of everybody is one more example of what somebody can be like
        b, unsure = weigh(one_at, one_did, np.tile(middle, (m * s, 1)), across(np.tile(width, (m * s, 1))), 5)
        middle = b.mean(0)
        width = ((b - middle) ** 2 + np.einsum("nff->nf", unsure)).mean(0) + 0.01
    knows = {"middle": np.round(middle, SAVED), "width": np.round(width, SAVED)}
    memories = np.stack([remembers(at[:, j], did[:, j], knows) for j in range(s)], axis=1)
    mind = begins(m, knows)
    for j in range(s):
        mind = takes_in(mind, memories[:, j], knows)
    usual, fit = np.full(len(TRIES), 1 / len(TRIES)), fits(mind, knows)
    for _ in range(200):
        usual = weighted(usual, fit).mean(0)

    def best_part(some, j):
        base, far = step(memories[some, :j], knows)
        rows = np.arange(len(far))[:, None]
        p = odds(base[0, at[some, j]][..., None] + far[rows, at[some, j]][..., None] * PARTS)
        hit = did[some, j][..., None]
        return float(PARTS[np.where(hit == 1, np.log(p), np.log(1 - p)).sum((0, 1)).argmax()])

    return knows | {"consistent": np.round(usual, SAVED), "schedule": np.array([0.0] + [best_part(slice(None), j) for j in range(1, s)]),
                    "twenty": best_part(slice(20), min(3, s - 1))}


def learned(group, world, n):
    return _learns(group % GROUPS, world, tuple(sorted((k, v) for k, v in n.items() if k != "world")))


# Lives, saved.

def she(i, about, n, world):
    """One person who will be known, from a seed of their own."""
    rng = np.random.default_rng([139, i, COUPLES.index(about)])
    r, who = people(rng, 1, n, world)
    at, did = lived(rng, who, n["occasions"])
    return r[0], who[0], at[0], did[0]


def grow(ids, about, n, world, group, only=None):
    """`only`: everybody has this consistency, though he learned in another world."""
    r, who, at, did = (np.stack(c) for c in zip(*(she(i, about, n, only or world) for i in ids), strict=True))
    knows = learned(group, world, n)
    memories = np.stack([remembers(at[:, j], did[:, j], knows) for j in range(n["stretches"])], axis=1)
    return {"r": r, "who": who, "often": did[:, :-1].mean((1, 2)), "memories": memories, "next": (at[:, -1], did[:, -1])}


def group_of(ids):
    return ids[0] // BLOCK % GROUPS


def train(params, seeds, state):
    """Let the couples live in the mild world, and save them. Each of `seeds` is one couple."""
    n = {**OURS, **params.get("ours", {})}
    saved = dict((state or {}).get("lives", {}))
    for start in range(0, len(seeds), BLOCK):
        ids = seeds[start:start + BLOCK]
        for about in COUPLES:
            knower = COUPLES[1 - COUPLES.index(about)]
            for i, memory in zip(ids, grow(ids, about, n, n["world"], group_of(ids))["memories"], strict=True):
                saved[f"{knower}-{i}"] = [" ".join(f"{x:g}" for x in row) for row in memory]
    return {"made": n, "couples": list(seeds), "lives": saved}


# What each way foretells.

def says(life, knows, n, world, looks):
    """After each number of stretches in `looks`: the chance of what she does in a new stretch."""
    m, true = len(life["r"]), WORLDS[world]
    truth = {"middle": USUAL, "width": np.array([n["ready"] ** 2] + [n["weighs"] ** 2] * 5)}
    tries = np.minimum(np.array(true), 0.995)
    mind = begins(m, knows)
    told = {k: v[:, :len(true)] for k, v in begins(m, truth).items()}
    often = life["often"]
    apart = abs(often[:, None] - often) + 9 * np.eye(m)
    partner = apart.argmin(1)
    out = {}
    for j in range(n["stretches"] + 1):
        if j in looks:
            base, far = step(life["memories"][:, :j], knows)
            each, fit = chances(mind, knows), fits(mind, knows)
            usual = np.tile(knows["consistent"], (m, 1))
            hers = weighted(usual, fit)
            theirs = chances(told, truth, tries)
            as_told = weighted(np.full((m, len(true)), 1 / len(true)), fits(told, truth))
            exact = (life["r"][:, None] == np.array(true)).astype(float)
            mix = lambda w, p: np.einsum("nr,nrc->nc", w, p)
            out[j] = {"new": np.tile(odds(base), (m, 1)), "half": odds(base + 0.5 * far), "sure": odds(base + far),
                      "twenty": odds(base + knows["twenty"] * far), "schedule": odds(base + knows["schedule"][j] * far),
                      "personal": mix(hers, each), "everybody": mix(usual, each), "swapped": mix(hers[partner], each),
                      "ideal": mix(as_told, theirs)}
            if exact.sum(1).all():
                out[j]["knowing"] = mix(exact, theirs)
        if j < n["stretches"]:
            mind = takes_in(mind, life["memories"][:, j], knows)
            told = takes_in(told, again(life["memories"][:, j], knows, truth), truth, tries)
    return out


def again(memory, knows, truth):
    """The same memory, for somebody who began with other ideas of the usual."""
    firm, way = split(memory)
    return np.hstack([memory[:, :21], way - np.einsum("nfg,g->nf", firm, truth["middle"] - knows["middle"])])


def off(guess, truly):
    return {way: 100 * ((p - truly) ** 2).mean() for way, p in guess.items()}


def looked(stretches):
    """After how many stretches he is asked, the end included."""
    return sorted({*(j for j in LOOKS if j <= stretches), stretches})


def follows(ids, about, n, world, group, only=None, saved=None):
    """A block of couples through their lives: how far off each way is after each look, and before every stretch."""
    life = grow(ids, about, n, world, group, only)
    if saved is not None:
        life["memories"] = saved
    knows, s = learned(group, world, n), n["stretches"]
    looks = looked(s)
    guess = says(life, knows, n, only or world, range(s + 1))
    truly = [chance(life["who"][:, j], np.tile(ALL, (len(ids), 1))) for j in range(s + 1)]
    out = {f"after_{j}_{way}": x for j in looks for way, x in off(guess[j], truly[-1]).items()}
    before = [off(guess[j], truly[j]) for j in range(s)]
    return out | {f"all_along_{way}": float(np.mean([b[way] for b in before])) for way in before[0]}, life


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    state = params["state"]
    start = seed * BLOCK % len(state["couples"])
    ids = state["couples"][start:start + BLOCK]
    group, out = group_of(ids), {}
    for about in COUPLES:
        knower, here = COUPLES[1 - COUPLES.index(about)], {}
        kept = n == state["made"]
        saved = np.array([[[float(x) for x in row.split()] for row in state["lives"][f"{knower}-{i}"]] for i in ids]) if kept else None
        for world in ("mild", "wide"):
            found, life = follows(ids, about, n, world, group, saved=saved if world == n["world"] else None)
            here |= {f"{world}_{k}": v for k, v in found.items()}
            last = n["stretches"]
            for way in ("half", "schedule", "everybody", "twenty", "sure", "new"):
                here[f"{world}_beats_{way}"] = found[f"after_{last}_{way}"] - found[f"after_{last}_personal"]
            for way in ("personal", "schedule"):
                for j in looked(last):
                    here[f"{world}_{way}_over_half_after_{j}"] = found[f"after_{j}_half"] - found[f"after_{j}_{way}"]
                here[f"{world}_{way}_grows"] = here[f"{world}_{way}_over_half_after_{last}"] - here[f"{world}_{way}_over_half_after_3"]
            here[f"{world}_room"] = found[f"after_{last}_schedule"] - found[f"after_{last}_ideal"]
            here[f"{world}_swap_takes_half"] = (found[f"after_{last}_swapped"] - found[f"after_{last}_personal"]) - 0.5 * here[f"{world}_beats_schedule"]
            if world == n["world"] and kept:
                here["not_the_same"] = goes_on(life, saved, ids, about, n, world, group)
        if kept:
            here |= asked_once(ids, about, n, group)
        out |= {f"{knower}_{key}": float(value) for key, value in here.items()}
    return out | {f"both_{key[7:]}": (out[key] + out["marie_" + key[7:]]) / 2 for key in out if key.startswith("johnny_")}


def goes_on(life, saved, ids, about, n, world, group):
    """A saved life and one that was never saved live through one stretch more. Is there any difference at all?"""
    never, knows = grow(ids, about, n, world, group), learned(group, world, n)
    more = remembers(*life["next"], knows)[:, None]
    ends = []
    for memories in (saved, never["memories"]):
        longer = {**life, "memories": np.concatenate([memories, more], axis=1)}
        ends.append(says(longer, knows, {**n, "stretches": n["stretches"]}, world, [n["stretches"]])[n["stretches"]]["personal"])
    return float(max(abs(ends[0] - ends[1]).max(), abs(saved - never["memories"]).max()) > 0)


def asked_once(ids, about, n, group):
    """Somebody of whom nothing carries over, met by one who learned in the wide world; a world where all are as consistent; fewer changes."""
    s, here = n["stretches"], {}
    nothing, _ = follows(ids, about, n, "wide", group, only="nothing")
    for way in ("personal", "schedule", "half", "sure", "everybody"):
        here[f"nothing_costs_{way}"] = nothing[f"after_{s}_{way}"] - nothing[f"after_{s}_new"]
    alike, _ = follows(ids, about, n, "alike", group)
    here["alike_costs"] = alike[f"after_{s}_personal"] - alike[f"after_{s}_schedule"]
    here["alike_beats_half"] = alike[f"after_{s}_half"] - alike[f"after_{s}_personal"]
    fewer = {**n, "stretches": 3, "occasions": n["occasions"] * s // 3}
    for world in ("mild", "wide"):
        found, _ = follows(ids, about, fewer, world, group)
        for way in ("personal", "schedule", "half"):
            here[f"{world}_repeated_{way}"] = found[f"after_3_{way}"]
    return here
