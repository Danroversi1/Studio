"""The page climbs, from Johnny to Armand, Ilya, Marie, the government, and at last to Mr X. What happens?

Dan's question of December 28, 2026. Mr X is the feared rival and one of the brightest minds alive. By canon nobody could have
understood what stood on the page, and whether Mr X is the exception is Dan's to decide, so both are played.

What is passed on by word gets lost on the way. Three things can reach Mr X:

    power   what the finding can do
    crash   that it did harm
    yes     that the best people read it and said it looked right

Then he and Armand each leave it, mend it and use it at once, or try it out small first. Whoever is first takes most of the
prize, and each loses if the other wins. How likely it is that a mended finding still does harm, each has learned from his
own career: from failures of other people that he took over. Mr X could nearly always see what the others hadn't.
What either does also depends on what he expects of the other. That is found by letting many such pairs learn from each
other's choices until nobody changes any more.

    kept        the government keeps it. Mr X never hears of it
    by_word     it reaches him by word, through everybody
    by_page     the page itself reaches him, with what is left of the words
    first_hand  Johnny himself tells him all three
    together    as first_hand, and the government offers both one small trial that they do together. Either may decline

The accident of the film has happened; "a second one" is another. Outside canon, and every number is assumed.
"""

import numpy as np

WAYS = ("kept", "by_word", "by_page", "first_hand", "together")
OURS = {
    "keeps": 0.77,       # how likely each thing survives one retelling
    "hops": 7,           # Armand, Ilya, Marie, the agent, the director, the president, Mr X
    "beyond": 0.1,       # of the failures that somebody took over, how many were beyond him too
    "mends": 0.92,       # how often mending works on the others
    "beyond_fails": 0.9,  # how often it still does harm if it is beyond him
    "yes_then": 0.3,     # how often good people had passed an ordinary failure; those beyond everybody always
    "career": 200,       # failures that he took over
    "beyond_armand": 0.3,  # the same for Armand's lab: more is beyond them
    "prize": 3.0,        # what the finding is worth, in the middle; a page that climbs is from the top third
    "harm": 5.0,         # what doing harm costs whoever did it
    "trial": 0.6,        # what a small trial costs
    "tells": 0.95,       # how often it tells the truth
    "late": 0.3,         # what is left for the second
    "even": 0.6,         # what each gets if both come at once
    "rivalry": 0.5,      # what the other's prize takes from him
    "exception": False,  # can Mr X understand it after all? He doesn't know
}
PAIRS, ROUNDS = 300, 80


def train(params, seeds, state):
    """Each pair learns in its own world."""
    return state


def learned(rng, beyond, n):
    """What he makes of a page by what he heard (crash, yes), by counting how his mended ones turned out."""
    k = n["career"]
    is_beyond = rng.random(k) < beyond
    passed = is_beyond | (rng.random(k) < n["yes_then"])
    harm = rng.random(k) < np.where(is_beyond, n["beyond_fails"], 1 - n["mends"])
    a = 2 * (1 - n["mends"])
    return {"yes": (harm[passed].sum() + a) / (passed.sum() + 2), "crash": (harm.sum() + a) / (k + 2)}


def believes(k, crash, yes):
    """If he hasn't heard that it did harm, he takes it for a finding like any other, and those fail half as often."""
    return np.where(crash, np.where(yes, k["yes"], k["crash"]), k["crash"] / 2)


def worths(p, g, h, other, n):
    """What leaving, going at once and trying first are worth to him, by what the other is expected to do."""
    ok, passes, slip = 1 - p, (1 - p) * n["tells"], p * (1 - n["tells"])
    _, goes, tries = other
    won = goes * ok
    after = tries * passes
    leave = -n["rivalry"] * g * (won + after)
    go = ok * g * (1 - won + won * n["even"]) - p * h
    go -= n["rivalry"] * g * (won * (ok * n["even"] + p) + after * (ok * n["late"] + p))
    get = g * (won * n["late"] + after * n["even"] + 1 - won - after)
    lose = g * (won * (passes * 1 + (1 - passes)) + after * (passes * n["even"] + 1 - passes))
    tried = passes * get - slip * h - n["trial"] - n["rivalry"] * lose
    return np.stack([leave, go, tried])


def jointly(p, g, h, n):
    passes, slip = (1 - p) * n["tells"], p * (1 - n["tells"])
    return passes * n["even"] * g * (1 - n["rivalry"]) - slip * h - n["trial"] / 2


def settle(x, a, thirds, n, alone):
    """Many pairs, each answering what the others in the same place did, until it settles."""
    sx, sa = np.full((3, 3), 1 / 3), np.full((3, 3), 1 / 3)   # what is done, by third of the prize
    if alone:
        sx = np.tile([[1.0], [0.0], [0.0]], (1, 3))
    for i in range(ROUNDS):
        step = 1 / (1 + i / 4)
        for who, me, other in ((0, x, sa), (1, a, sx)):
            if who == 0 and alone:
                continue
            v = worths(*me, other[:, thirds], n)
            soft = np.exp((v - v.max(0)) / 0.1)
            soft /= soft.sum(0)
            now = np.stack([soft[:, thirds == t].mean(1) for t in range(3)], 1)
            if who == 0:
                sx = sx + step * (now - sx)
            else:
                sa = sa + step * (now - sa)
    return sx, sa


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = np.random.default_rng([118, seed])
    size = PAIRS + 1
    know_x = [learned(rng, n["beyond"], n) for _ in range(size)]
    know_a = [learned(rng, n["beyond_armand"], n) for _ in range(size)]
    kx, ka = ({k: np.array([one[k] for one in many]) for k in ("yes", "crash")} for many in (know_x, know_a))
    g = n["prize"] * np.exp(rng.normal(0, 0.6, size))
    top = np.quantile(g[1:], 2 / 3)
    g[0] = rng.choice(g[1:][g[1:] >= top])     # the page of the film climbed because it could do much
    thirds = np.searchsorted(np.quantile(g[1:], [1 / 3, 2 / 3]), g)
    hx, ha = (n["harm"] * np.exp(rng.normal(0, 0.4, size)) for _ in range(2))
    luck = rng.random((3, size))
    out = {"prize": g[0]}
    pa = ka["yes"]                             # Armand has it from Johnny himself: he knows everything
    for way in WAYS:
        stays = n["keeps"] ** n["hops"]
        power, crash, yes = (np.ones(size, bool) if way in ("first_hand", "together") else x < stays for x in luck)
        if way == "by_page":
            power = np.ones(size, bool)
        px = believes(kx, crash, yes)
        gx = np.where(power, g, n["prize"])
        sx, sa = settle((px, gx, hx), (pa, g, ha), thirds, n, way == "kept")
        vx, va = (worths(p[:1], z[:1], h[:1], s[:, thirds[:1]], n)[:, 0]
                  for p, z, h, s in ((px, gx, hx, sa), (pa, g, ha, sx)))
        does = {"x": 0 if way == "kept" else int(np.argmax(vx)), "armand": int(np.argmax(va))}
        joint = False
        if way == "together":
            joint = all(jointly(p[0], z[0], h[0], n) >= v.max() for p, z, h, v in ((px, gx, hx, vx), (pa, g, ha, va)))
        truly = {"x": 1 - n["mends"] if n["exception"] else n["beyond_fails"], "armand": n["beyond_fails"]}
        harm = {}
        for who, act in does.items():
            harm[who] = truly[who] * (n["tells"] and (0.0, 1.0, 1 - n["tells"])[act])
            for i, name in enumerate(("leaves", "goes", "tries")):
                out[f"{who}_{name}_{way}"] = 100.0 * (act == i and not joint)
        if joint:
            harm = {"x": truly["armand"] * (1 - n["tells"]), "armand": 0.0}
        out[f"joint_{way}"] = 100.0 * joint
        out[f"harm_x_{way}"], out[f"harm_armand_{way}"] = 100 * harm["x"], 100 * harm["armand"]
        out[f"second_{way}"] = 100 * (1 - (1 - harm["x"]) * (1 - harm["armand"]))
        out[f"x_expects_harm_{way}"] = 100 * px[0]
        out[f"x_knows_crash_{way}"], out[f"x_knows_yes_{way}"] = 100.0 * crash[0], 100.0 * yes[0]
        for i, name in enumerate(("low", "middle", "top")):
            out[f"others_x_go_{name}_{way}"], out[f"others_armand_go_{name}_{way}"] = 100 * sx[1, i], 100 * sa[1, i]
    out["armand_expects_harm"] = 100 * pa[0]
    for way in WAYS[1:]:
        out[f"more_accidents_{way}"] = out[f"second_{way}"] - out["second_kept"]
        out[f"armand_rushes_{way}"] = out[f"armand_goes_{way}"] - out["armand_goes_kept"]
    out["first_hand_spares"] = out["second_by_page"] - out["second_first_hand"]
    out["together_spares"] = out["second_first_hand"] - out["second_together"]
    return {k: float(x) for k, x in out.items()}
