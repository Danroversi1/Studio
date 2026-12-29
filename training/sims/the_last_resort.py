"""The whole climb with Dan's decisions of December 29: Johnny calls Ilya, Ilya warns, Armand decides, and Mr X is asked last.

Joins rounds 126 to 129. A page has failed, and Ilya had approved it. A repair is about to be used, and a source that nobody
understands warns of it. Some repairs do harm and some don't.

    Johnny   tells Ilya that it was his page, or spares him
    Ilya     passes the warning on and says how the repair looks to him, or keeps quiet (as he learned to in round 126)
    Armand   hears what Ilya says, and races or visibly steps back (as in round 127). He decides before Mr X is asked
    Mr X     hears all of it, knows who approved the first page, and goes by what comes to his mind (as in round 129)
    Johnny   asks him about the one that went wrong, or doesn't

What happened in Mr X's disaster and what it cost him are kept apart: he remembers in any case that it did harm (round 129's fault).
Whether he paid for it, both of Johnny's sentences and how far Mr X trusts a memory that somebody else has brought up are set by hand.
Outside canon except for what Dan decided, and every number is assumed.
"""

import itertools

import numpy as np

from sims import who_paid_for_it, wrong_before
from sims.it_reaches_mr_x import OURS as RACE
from sims.who_could_have import OURS as CHAIN
from sims.who_could_have import SEEN, believes, does, race

OURS = {**who_paid_for_it.OURS,
        "beyond": wrong_before.OURS["beyond"],   # what is beyond everybody. What was beyond Mr X in his career is round 129's
        "like": 0.0,   # what the approval means he has learned in round 126, so it doesn't count twice
        "trusts": 0.5,       # how much a memory counts that somebody else has brought up
        "name": 3.0}         # what a wrong warning costs Ilya: round 128's dear name
PASTS = ("he_paid", "others_paid")


def train(params, seeds, state):
    return state


def recalls(meant, passed, past, asked, noise, n):
    """How likely harm is by what comes to his mind, and what it would cost him."""
    m, was = who_paid_for_it.with_past(meant, passed, past, n)
    idx = who_paid_for_it.comes_to_mind(m, was, "wrong" if asked else "nothing", past, noise, n)
    seen, it = np.take_along_axis(m, idx, 1), idx == 0
    bad, own = (seen < 0) | it, np.where(seen < 0, -seen, 0.0)
    counts = np.where(it & asked, n["trusts"], 1.0)
    p = ((bad * counts).sum(1) + 2 * (1 - RACE["mends"])) / (counts.sum(1) + 2)
    return p, ((own * counts).sum(1) + RACE["harm"]) / ((bad * counts).sum(1) + 1)


def run(params, seed):
    n = {**wrong_before.OURS, **CHAIN, **OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    past_n = {**n, "beyond": who_paid_for_it.OURS["beyond"]}
    rng, out = np.random.default_rng([130, seed]), {}
    passes, weight = wrong_before.settle(rng, n)
    d = wrong_before.deal(rng, n["people"], n, "ilya")
    d = {k: v[d["warned"]] for k, v in d.items()}
    m = len(d["p"])
    meant, passed = who_paid_for_it.careers(rng, {**past_n, "people": m})
    noise = rng.gumbel(size=meant.shape)
    own = np.exp(n["own"] * np.where(d["beyond"], 0, np.where(d["harmful"], 1, -1)))
    guess = np.clip(rng.beta(3.0, 12.0, m), 0.01, 0.9)
    ga, ha = RACE["prize"] * np.exp(rng.normal(0, 0.6, m)), RACE["harm"] * np.exp(rng.normal(0, 0.4, m))
    looks, every = 1 + d["wrong"].astype(int), np.arange(m)
    mind = {(past, asked): recalls(meant, passed, past, asked, noise, past_n) for past in PASTS for asked in (False, True)}

    def he(past, asked, said):
        p, cost = mind[past, asked]
        return believes(believes(p, own), weight[1, said]), d["g"], cost * d["h"] / RACE["harm"]

    # Armand decides first. He knows how such men act who haven't been asked, but not which kind this one is
    half = rng.random(m) < 0.5
    settled = {}
    for said in range(3):
        a, b = he("he_paid", False, said), he("others_paid", False, said)
        mixed = tuple(np.where(half, u, v) for u, v in zip(a, b, strict=True))
        settled[said] = race(mixed, (believes(guess, weight[1, said]), ga, ha), n)

    hurts = np.array([0.0, 1.0, 1 - RACE["tells"]])
    acts = {}
    for past, asked, said in itertools.product(PASTS, (False, True), range(3)):
        x = he(past, asked, said)
        acts[past, asked, said] = [does(*x, deeds) for deeds in (settled[said][0], SEEN)]

    def ends(past, asked, said, waits=None):
        w = np.array([settled[k][1] for k in range(3)])[said] if waits is None else np.full(m, float(waits))
        harm, slow = np.zeros(m), np.zeros(m)
        for i, share in enumerate((1 - w, w)):
            act = np.stack([acts[past, asked, k][i] for k in range(3)])[said, every]
            harm += share * d["harmful"] * hurts[act]
            slow += share * (act != 1)
        return 100 * harm.mean(), 100 * slow[~d["harmful"]].mean()

    quiet = np.zeros(m, int)
    after = {name: np.where(passes[told, d["wrong"].astype(int)] > 0, looks, 0) for told, name in enumerate(("spared", "told"))}
    for (name, said), past, asked in itertools.product(
            {"quiet": quiet, "speaks": looks, **after}.items(), PASTS, (False, True)):
        key = f"{name}_{past}_{'asked' if asked else 'not'}"
        out[f"harm_{key}"], out[f"slowed_{key}"] = ends(past, asked, said)
        out[f"raced_{key}"], out[f"waited_{key}"] = ends(past, asked, said, 0)[0], ends(past, asked, said, 1)[0]
    for name, said in after.items():
        out[f"speaks_{name}"] = 100 * (said > 0).mean()
        out[f"armand_waits_{name}"] = 100 * np.array([settled[k][1] for k in range(3)])[said].mean()
    out["harmful"] = 100 * d["harmful"].mean()
    both = lambda pre, asked: (out[f"{pre}_he_paid_{asked}"] + out[f"{pre}_others_paid_{asked}"]) / 2
    for pre in ("spared", "told", "quiet", "speaks"):
        for asked in ("not", "asked"):
            out[f"open_{pre}_{asked}"] = both(f"harm_{pre}", asked)
            out[f"open_slowed_{pre}_{asked}"] = both(f"slowed_{pre}", asked)
    out["call_alone"] = out["open_spared_not"] - out["open_told_not"]
    out["question_alone"] = out["open_spared_not"] - out["open_spared_asked"]
    out["both"] = out["open_spared_not"] - out["open_told_asked"]
    out["question_after_call"] = out["open_told_not"] - out["open_told_asked"]
    out["call_after_question"] = out["open_spared_asked"] - out["open_told_asked"]
    out["answer_matters"] = out["harm_told_others_paid_asked"] - out["harm_told_he_paid_asked"]
    out["answer_matters_spared"] = out["harm_spared_others_paid_asked"] - out["harm_spared_he_paid_asked"]
    return {k: float(v) for k, v in out.items()}
