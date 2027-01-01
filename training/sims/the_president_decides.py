"""Before the page goes to Mr X, somebody has to decide it. What does the president do, and what comes of it?

Round 118 only let the page be passed on. Here the president chooses, on what an intelligence agent says: how likely is it
that Mr X finds it by himself? The four choices and the agent's part are GPT's proposal of December 29, 2026 (UTC).

    keep     nobody tells him. If he finds it by himself he doesn't know that it did harm
    warn     he hears that such a finding exists, that it did harm, and that good people had passed it, and doesn't get it.
             That it exists helps him to find it
    trial    he sees it under watch. Both sides hold still until one small trial is done, so that waiting costs neither
             the race. He may decline, or use it in secret
    give     he gets it with everything that is known

What Mr X and Armand then do is worked out as in round 118. The president wants no second accident anywhere, and minds one
more if a warning was held back. The president has to foretell Mr X:

    like_armand   he will see the danger as Armand does
    as_he_is      he expects of it what he really does. Nobody has that; it shows what the first one costs

How much the agent's word is worth the president has learned from earlier cases. Outside canon, every number is assumed.
"""

import numpy as np

from sims import it_reaches_mr_x as before
from sims.it_reaches_mr_x import believes, jointly, learned, settle, worths

CHOICES = ("keep", "warn", "trial", "give")
PRESIDENTS = ("like_armand", "as_he_is")
OURS = {
    **before.OURS,
    "vague": 1.0,        # how far off the agent's word is
    "cases": 40,         # earlier cases in which it turned out whether a rival found something
    "hint": 0.2,         # how much closer it brings him to know that it exists
    "watch": 0.5,        # how likely he is caught if he uses it in secret
    "caught": 10.0,      # and what that costs him
    "blame": 0.5,        # how much worse an accident is to the president if a warning was held back
    "closest": 1.0,      # he finds it by himself with a chance between nothing and this
}


def train(params, seeds, state):
    return state


def expit(x):
    return 1 / (1 + np.exp(-x))


def act(p, g, h, other, third, n):
    """What the first one does with the page in his hands: 0 leave, 1 use at once, 2 try first."""
    return int(np.argmax(worths(p[:1], g[:1], h[:1], other[:, [third]], n)[:, 0]))


def harm_of(does, fails, n):
    return fails * (0.0, 1.0, 1 - n["tells"])[does]


def either(a, b):
    return 1 - (1 - a) * (1 - b)


def under_watch(p, g, h, find, freely, n):
    """What Mr X does if he is offered the trial: (declines, uses it in secret, goes on although the trial failed).

    `freely` is what leaving, going and trying are worth to him while Armand is free to do as he likes.
    """
    waits = jointly(p, g, h, n)
    secret = (1 - p) * g - p * h - n["watch"] * n["caught"]
    alone = find * freely.max() + (1 - find) * freely[0]
    after = p * n["tells"] / (p * n["tells"] + (1 - p) * (1 - n["tells"]))
    defies = (1 - after) * g - after * h - n["watch"] * n["caught"] > 0
    return alone > max(waits, secret), secret > waits, defies


def outcomes(px, g, hx, armand, others, find, third, fails, n):
    """How likely a second accident is under each choice, if Mr X expects harm as in `px` (told, untold)."""
    told, untold = px
    (sx_told, sa_told), (sx_un, sa_un), alone = others
    pa, ha, afails = armand
    kept = harm_of(alone, afails, n)
    after = {"told": either(harm_of(act(told, g, hx, sa_told, third, n), fails, n),
                            harm_of(act(pa, g, ha, sx_told, third, n), afails, n)),
             "untold": either(harm_of(act(untold, g, hx, sa_un, third, n), fails, n),
                              harm_of(act(pa, g, ha, sx_un, third, n), afails, n))}
    nearer = find + (1 - find) * n["hint"]
    out = {"keep": find * after["untold"] + (1 - find) * kept, "warn": nearer * after["told"] + (1 - nearer) * kept,
           "give": after["told"]}
    freely = worths(told[:1], g[:1], hx[:1], sa_told[:, [third]], n)[:, 0]
    declines, secret, defies = under_watch(told[0], g[0], hx[0], nearer, freely, n)
    slip = fails * (1 - n["tells"])
    out["trial"] = out["warn"] if declines else either(fails, kept) if secret else fails if defies else slip
    return out, (declines, secret, defies)


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = np.random.default_rng([119, seed])
    size = before.PAIRS + 1
    know_x, know_a = ([learned(rng, n[k], n) for _ in range(size)] for k in ("beyond", "beyond_armand"))
    kx, ka = ({k: np.array([one[k] for one in many]) for k in ("yes", "crash")} for many in (know_x, know_a))
    g = n["prize"] * np.exp(rng.normal(0, 0.6, size))
    g[0] = rng.choice(g[1:][g[1:] >= np.quantile(g[1:], 2 / 3)])
    thirds = np.searchsorted(np.quantile(g[1:], [1 / 3, 2 / 3]), g)
    hx, ha = (n["harm"] * np.exp(rng.normal(0, 0.4, size)) for _ in range(2))
    yes, no = np.ones(size, bool), np.zeros(size, bool)
    pa, third = ka["yes"], thirds[0]
    views = {"as_he_is": (believes(kx, yes, yes), believes(kx, no, no)), "like_armand": (ka["yes"], ka["yes"])}

    # How close he is, what the agent says, and what the president has learned to make of it.
    find = n["closest"] * rng.random()
    past = rng.normal(0, 1.5, n["cases"])
    said = past + n["vague"] * rng.normal(size=n["cases"])
    trust = (said @ past) / (said @ said + 1)
    level = np.log((find + 0.01) / (1.01 - find))
    guess = float(expit(trust * (level + n["vague"] * rng.normal())))
    out = {"find": 100 * find, "agent_off": 100 * abs(guess - find)}

    fails = 1 - n["mends"] if n["exception"] else n["beyond_fails"]
    chosen, real = {}, None
    for who in ("as_he_is", "like_armand"):
        px = views[who]
        others = [settle((p, g, hx), (pa, g, ha), thirds, n, False) for p in px]
        alone = act(pa, g, ha, np.tile([[1.0], [0.0], [0.0]], (1, 3)), third, n)
        world = (px, g, hx, (pa, ha, n["beyond_fails"]), (*others, alone))
        # The president takes it for beyond anybody, as Johnny says.
        expects, _ = outcomes(*world, guess, third, n["beyond_fails"], n)
        loss = {c: expects[c] * (1 + n["blame"] * (c == "keep")) for c in CHOICES}
        for name, allowed in ((who, CHOICES), (f"{who}_no_trial", ("keep", "warn", "give"))):
            chosen[name] = min(allowed, key=lambda c, x=loss: (round(x[c], 6), -CHOICES.index(c)))
        out[f"expects_give_{who}"] = 100 * expects["give"]
        out[f"expects_keep_{who}"] = 100 * expects["keep"]
        if who == "as_he_is":
            real, (declines, secret, defies) = outcomes(*world, find, third, fails, n)
    for c in CHOICES:
        out[f"second_{c}"] = 100 * real[c]
    out["declines"], out["uses_in_secret"], out["defies"] = (100.0 * bool(x) for x in (declines, secret, defies))
    best = min(CHOICES, key=lambda c: real[c])
    for who in PRESIDENTS:
        out[f"second_by_{who}"] = 100 * real[chosen[who]]
        out[f"thought_{who}"] = out[f"second_by_{who}"] - 100 * real[best]
        for c in CHOICES:
            out[f"{who}_{c}"] = 100.0 * (chosen[who] == c)
        plain = chosen[f"{who}_no_trial"]
        out[f"no_trial_{who}"] = 100 * real[plain]
        for c in ("keep", "warn", "give"):
            out[f"no_trial_{who}_{c}"] = 100.0 * (plain == c)
    out["no_trial_costs_to_misjudge"] = out["no_trial_like_armand"] - out["no_trial_as_he_is"]
    out["costs_to_misjudge_him"] = out["second_by_like_armand"] - out["second_by_as_he_is"]
    out["give_over_keep"] = out["second_give"] - out["second_keep"]
    out["warn_over_keep"] = out["second_warn"] - out["second_keep"]
    out["trial_over_give"] = out["second_trial"] - out["second_give"]
    out["trial_over_keep"] = out["second_trial"] - out["second_keep"]
    out["blind_by"] = out["second_give"] - out["expects_give_like_armand"]
    return {k: float(x) for k, x in out.items()}
