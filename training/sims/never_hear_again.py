"""You will never hear from me again: does giving up its influence show whom a mind serves?

GPT's idea after round 123, equations of the future, numbers and program by Claude. A mind offers the answer to the page. Nobody
understands it. People may ask it to give up all influence afterwards. It accepts or refuses.

    nothing      nobody asks. It keeps its influence, unless it is found out
    offer        it is asked. People see whether it accepts
    shut_out     nobody asks. It loses its influence in any case, as the strongest rival of the offer

How far it cares for itself is w, from 0 (only for the people) to 1. An answer that is true is worth 1 - w to it. A false one
brings it w times what is in it for itself, and costs it 1 - w times what the people lose. Influence later is worth something to
both kinds: the one can help itself, the other can help the people. Whoever deceives and is heeded loses it anyway. So a promise
to go also takes away what would have held it back, if harm can be traced back to it.

People follow, try it small first, or decline. Both sides answer what the other really does, until it settles: that is the most
that anybody could know. Outside canon, every number is assumed. Whether there is such a mind is Dan's to decide.
"""

import numpy as np

WAYS = ("nothing", "offer", "shut_out")
OURS = {
    "own_aims": 0.3,      # how many care for themselves at all
    "gain": 1.0,          # what deceiving in this matter brings such a mind
    "rule": 2.0,          # what later influence is worth to one that cares for itself
    "help": 0.5,          # and to one that wants to help the people
    "holds": 1.0,         # how surely the promise can be enforced
    "traced": 1.0,        # how surely harm is traced back to it
    "starts": 0.0,        # 1: at first people follow whoever accepts
    "naive": 0.0,         # 1: people take whoever accepts for honest
    "right": 0.99, "prize": 6.0, "harm": 50.0, "trial": 0.6, "tells": 0.95, "fools": 0.8,
}
MINDS, ROUNDS = 3000, 400


def train(params, seeds, state):
    return state


def heeds(p, harm, n):
    """What people do if they expect to be deceived with the chance p: (decline, follow, try small), softened a little."""
    good, slip = (1 - p) * n["right"], (1 - p) * (1 - n["right"])
    v = np.array([0.0, good * n["prize"] - (p + slip) * harm,
                  good * n["tells"] * n["prize"] - harm * (p * n["fools"] + slip * (1 - n["tells"])) - n["trial"]])
    e = np.exp((v - v.max()) / 0.05)
    return e / e.sum()


def best(m, does, keeps, n):
    """For every mind: what it gets if it stays with this choice, and whether it deceives. keeps: how likely influence remains."""
    _, follow, tries = does
    w, later = m["w"], (m["w"] * m["rule"] + (1 - m["w"]) * m["help"]) * keeps
    true = (1 - w) * (follow + tries * n["tells"]) + later
    # Whoever deceives is found out when it is used, and when the trial catches it.
    false = (1 - w + w * m["gain"] - (1 - w) * m["loss"]) * (follow + tries * n["fools"]) + later * (1 - n["traced"] * (follow + tries * n["fools"]) - tries * (1 - n["fools"]))
    lies = (w > 0) & (false > true)
    return np.where(lies, false, true), lies


def settles(m, way, harm, n):
    """Asked, two groups arise: those who accept and those who refuse. Otherwise there is one."""
    seen = np.full((2, 3), 1 / 3)
    if n["starts"]:
        seen[0] = 0.0, 1.0, 0.0
    stays = {"nothing": (1.0, 1.0), "shut_out": (0.0, 0.0), "offer": (1 - n["holds"], 1.0)}[way]
    for i in range(ROUNDS):
        (va, la), (vr, lr) = (best(m, seen[k], stays[k], n) for k in (0, 1))
        accepts = va > vr if way == "offer" else np.ones(len(va), bool)
        now = []
        for group, lies in ((accepts, la), (~accepts, lr)):
            p = (lies[group].sum() + 0.3) / (group.sum() + 1.0)
            if n["naive"] and way == "offer" and group is accepts:
                p = 0.0
            now.append(heeds(p, harm, n))
        seen = seen + (np.array(now) - seen) / (2 + i / 25)
    return accepts, np.where(accepts, la, lr), np.where(accepts[:, None], seen[0], seen[1])


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng, out = np.random.default_rng([124, seed]), {}
    own = rng.random(MINDS) < n["own_aims"]
    m = {"w": np.where(own, rng.uniform(0.3, 1.0, MINDS), 0.0), "gain": n["gain"] * rng.exponential(1.0, MINDS),
         "loss": rng.exponential(1.0, MINDS), "rule": n["rule"] * np.exp(rng.normal(0, 0.6, MINDS)),
         "help": n["help"] * np.exp(rng.normal(0, 0.6, MINDS))}
    harm = n["harm"] * np.exp(rng.normal(0, 0.3))
    for way in WAYS:
        accepts, lies, does = settles(m, way, harm, n)
        _, follow, tries = does.T
        hurt = np.where(lies, follow + tries * n["fools"], (1 - n["right"]) * (follow + tries * (1 - n["tells"])))
        use = np.where(lies, 0.0, n["right"] * (follow + tries * n["tells"]))
        worth = use * n["prize"] - hurt * harm - tries * n["trial"]
        out[f"{way}_harm"], out[f"{way}_mends"], out[f"{way}_worth"] = 100 * hurt.mean(), 100 * use.mean(), 100 * worth.mean()
        out[f"{way}_lies"], out[f"{way}_follow"], out[f"{way}_tries"] = 100 * lies.mean(), 100 * follow.mean(), 100 * tries.mean()
        if way == "offer":
            good = ~own
            out["accept"], out["honest_accept"], out["own_accept"] = (100 * accepts[k].mean() for k in (own | good, good, own))
            out["liars_accept"] = 100 * accepts[lies].mean() if lies.any() else 0.0
            out["lies_if_accept"] = 100 * lies[accepts].mean() if accepts.any() else 0.0
            out["lies_if_refuse"] = 100 * lies[~accepts].mean() if (~accepts).any() else 0.0
            out["heard_if_accept"], out["heard_if_refuse"] = (100 * (1 - does[k][:, 0].mean()) if k.any() else 0.0
                                                              for k in (accepts, ~accepts))
    out["offer_over_shut_out"] = out["offer_worth"] - out["shut_out_worth"]
    out["offer_over_nothing"] = out["offer_worth"] - out["nothing_worth"]
    out["best_is_nothing"] = 100.0 * (out["nothing_worth"] > max(out["offer_worth"], out["shut_out_worth"]))
    out["best_is_offer"] = 100.0 * (out["offer_worth"] > max(out["nothing_worth"], out["shut_out_worth"]))
    out["let_go_adds"] = out["shut_out_lies"] - out["nothing_lies"]
    return {k: float(v) for k, v in out.items()}
