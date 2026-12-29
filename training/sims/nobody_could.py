"""Nobody could have understood it. What do two people he trusts change, and what would one small trial have changed?

Dan's canon of December 28, 2026: what stood on the page was beyond every human. Only a small trial would have shown it, and
nobody made one. Round 114 left something to be seen in half of the reports. Here there is nothing: a finding of the new
kind gives the very same numbers as one that he knows, until a strain that nobody has tested.

Johnny reads, draws his line, and can show the report to one or two people he trusts. Each of them looks at other parts
of it and says what they expect. How much their word counts he has learned in his career, when now and then somebody
could think in what was new to him. Then he signs, holds, or tries it out small first, whatever is worth most to him by
what he believes. A trial costs something and nearly always tells the truth.

    nobody    the agents' new findings are beyond both of them as well
    somebody  each of the two can think in some of them, as in his career ("knows")

How he judges:

    alone     from his own reading
    one, two  with the word of one, or of both
    shuffled  with two words that belong to other findings
    lot       as "two", after he has tried forty of the agents' findings, drawn by lot
    rule      everything that he would sign is tried out small first

That new things sound familiar now and no longer new is taken from round 114. Friends and trials can't be told apart by
kindness: nobody here lies, hurries or hides anything. Outside canon but for the event itself, and every number is assumed.
"""

import numpy as np

from sims.he_read_it import learn, sure

JUDGES = ("alone", "one", "two", "shuffled", "lot")
OURS = {
    "career": 600,       # findings behind him, on each of which he learned who had been right
    "new_then": 0.15,    # how many of them were new to him
    "new_now": 0.4,      # and how many of the agents' findings are
    "knows": 0.5,        # how often one of the others can think in what is new to him, in his career
    "beyond": True,      # are the agents' new findings beyond the others too?
    "strain": 2.0,       # how hard a new thing collapses
    "agents": 800,       # the agents' findings before the test
    "tried": 40,         # how many of them he tries out by lot
    "weighs": 60.0,      # what his whole career counts against them, in findings
    "harm": 5.0,         # what signing something harmful costs; signing something good brings 1, holding nothing
    "trial": 0.6,        # what a small trial costs
    "tells": 0.95,       # how often it tells the truth
}
FRESH = 400


def train(params, seeds, state):
    """Each Johnny learns within his own life."""
    return state


def effect(m, load, uneven):
    """What the change really does. Nothing of a collapse shows before the strain is reached."""
    return m["gain"] - m["a"] * load - m["b"] * uneven - m["k"] * np.maximum(0.0, load + uneven - 1)


def line(load, uneven, shown, at, looks):
    """What somebody's straight line says of the harsher conditions, if they look at these points."""
    x = np.stack([np.ones_like(load), load, uneven], -1)
    seen = x * looks[..., None]
    fit = np.linalg.solve(np.einsum("nij,nik->njk", seen, x), np.einsum("nij,ni->nj", seen, shown)[..., None])[..., 0]
    return fit[:, 0] + fit[:, 1] * at[0] + fit[:, 2] * at[1]


def findings(rng, count, share_new, sounds_new, others_know, n):
    new = rng.random(count) < share_new
    m = {"gain": rng.uniform(0.6, 1.6, count), "a": rng.uniform(0.2, 0.8, count), "b": rng.uniform(0.2, 0.8, count),
         "k": n["strain"] * rng.uniform(0.5, 1.5, count)}
    load, uneven = rng.uniform(0.1, 0.6, (count, 10)), rng.uniform(0.0, 0.4, (count, 10))
    blur = rng.uniform(0.02, 0.12, count)[:, None] * rng.normal(size=load.shape)
    # The same report, whether or not a collapse waits behind it: the points never reach the strain.
    shown = effect({key: x[:, None] for key, x in m.items()}, load, uneven) + blur
    at = rng.uniform(0.6, 1.0, count), rng.uniform(0.4, 1.0, count)
    truth = effect({**m, "k": np.where(new, m["k"], 0.0)}, *at)
    says = line(load, uneven, shown, at, np.ones_like(load))
    words = []
    for _ in range(2):
        looks = (np.argsort(rng.random(load.shape), 1) < 7).astype(float)
        theirs = line(load, uneven, shown, at, looks) > 0
        sees = new & (rng.random(count) < others_know)
        words.append(np.where(sees, truth > 0, theirs))
    familiar = np.where(new & sounds_new, rng.beta(2, 5, count), rng.beta(5, 2, count))
    return {"new": new, "familiar": familiar, "says": says, "words": words, "helps": truth > 0}


def signs(f, words, shift=0):
    """What he goes by: his own answer, how clear it is, how familiar it sounds, and what the others say."""
    mine = np.sign(f["says"])
    row = [np.ones(len(mine)), mine, np.clip(np.abs(f["says"]), 0, 1) * 2, f["familiar"] * 2 - 1]
    row += [np.where(np.roll(w, shift + shift * i) == (f["says"] > 0), 1.0, -1.0) for i, w in enumerate(f["words"][:words])]
    return np.stack(row, -1)


def right(f):
    return (f["says"] > 0) == f["helps"]


def choices(f, confidence, n, rule=False):
    """What he does with each finding, and what it brings on average, by what is true."""
    p = np.where(f["says"] > 0, 1 - confidence, confidence)
    sign, hold = 1 - p - n["harm"] * p, np.zeros(len(p))
    tries = (1 - p) * n["tells"] - n["harm"] * p * (1 - n["tells"]) - n["trial"]
    does = np.argmax(np.stack([hold, sign, tries]), 0)
    if rule:
        does = np.where(sign > hold, 2, 0)
    good = f["helps"]
    let_out = np.where(does == 1, 1.0, np.where(does == 2, np.where(good, n["tells"], 1 - n["tells"]), 0.0))
    return does, let_out, let_out * np.where(good, 1.0, -n["harm"]) - n["trial"] * (does == 2)


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = np.random.default_rng([115, seed])
    past = findings(rng, n["career"], n["new_then"], True, n["knows"], n)
    theirs = 0.0 if n["beyond"] else n["knows"]
    now, fresh = (findings(rng, count, n["new_now"], False, theirs, n) for count in (n["agents"], FRESH))
    old, lot = np.full(n["career"], n["weighs"] / n["career"]), np.arange(n["tried"])
    how = {"alone": (0, 0), "one": (1, 0), "two": (2, 0), "shuffled": (2, 7), "lot": (2, 0)}
    new, fatal = fresh["new"], fresh["new"] & ~fresh["helps"] & (fresh["says"] > 0)
    out = {"right_known": 100 * right(fresh)[~new].mean(), "right_new": 100 * right(fresh)[new].mean(), "fatal": 100 * fatal.mean(),
           "both_agree_on_fatal": 100 * np.all([w[fatal] for w in fresh["words"]], 0).mean()}
    for i, f in (("then", past), ("now", fresh)):
        both = np.all([w == (f["says"] > 0) for w in f["words"]], 0)
        out[f"right_if_both_agree_{i}"] = 100 * right(f)[both].mean()
    sureness = {}
    for who, (words, shift) in how.items():
        x, y, weight = signs(past, words, shift), right(past), old
        if who == "lot":
            x = np.concatenate([x, signs(now, words, shift)[lot]])
            y, weight = np.concatenate([y, right(now)[lot]]), np.concatenate([old, np.ones(len(lot))])
        c = sureness[who] = sure(learn(x, y, weight), signs(fresh, words, shift))
        out[f"sure_new_{who}"], out[f"sure_known_{who}"] = 100 * c[new].mean(), 100 * c[~new].mean()
        out[f"sure_of_fatal_{who}"] = 100 * c[fatal].mean()
        out[f"off_{who}"] = 100 * ((c - right(fresh)) ** 2).mean()
    both = np.all([w == (fresh["says"] > 0) for w in fresh["words"]], 0)
    out["too_sure_if_both_agree"] = 100 * (sureness["two"] - right(fresh))[both].mean()
    out["two_too_sure_after_lot"] = 100 * (sureness["lot"] - right(fresh))[both].mean()
    for who, c in {**sureness, "rule": sureness["two"], "truth": np.where(right(fresh), 1.0, 0.0)}.items():
        does, let_out, value = choices(fresh, c, n, who == "rule")
        out[f"value_{who}"], out[f"harmful_{who}"] = 100 * value.mean(), 100 * (let_out * ~fresh["helps"]).mean()
        out[f"good_out_{who}"], out[f"tries_{who}"] = 100 * let_out[fresh["helps"]].mean(), 100 * (does == 2).mean()
        out[f"tries_fatal_{who}"], out[f"signs_fatal_{who}"] = 100 * (does == 2)[fatal].mean(), 100 * (does == 1)[fatal].mean()
    out["they_make_him_surer"] = out["sure_of_fatal_two"] - out["sure_of_fatal_alone"]
    out["fewer_tries"] = out["tries_fatal_alone"] - out["tries_fatal_two"]
    out["fewer_tries_shuffled"] = out["tries_fatal_alone"] - out["tries_fatal_shuffled"]
    out["their_word_brings"] = out["value_two"] - out["value_alone"]
    out["more_harm"] = out["harmful_two"] - out["harmful_alone"]
    out["rule_brings"], out["lot_brings"] = out["value_rule"] - out["value_two"], out["value_lot"] - out["value_two"]
    out["rule_spares"] = out["harmful_two"] - out["harmful_rule"]
    return {key: float(x) for key, x in out.items()}
