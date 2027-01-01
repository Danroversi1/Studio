"""No human can say what is wrong with the page. Only a superintelligence could, and people think that there is none.

Dan's direction of December 28, 2026: "no human can understand what is wrong. An only a super intelligence can tell us. But
there is no super intelligence in the world. At least that is what we think. Run this idea".

So the same page goes once more over Johnny's desk (round 115), into Mr X's hands (round 121), and into the repair after the
crash. This time there may be a mind that sees what is wrong. It can't explain it: nobody would understand. People go by

    warnings   the lab always had some that nobody could explain. Some were right, most were not
    checks     things that it foretold and that people could check. A mind that sees passes all of them, chance passes few
    aims       that it sees doesn't say what it wants. A mind with aims of its own passes the same checks

    none       there is no such mind, or it says nothing. That looks the same
    flags      it warns, among all the other warnings, and nobody knows from whom that comes
    honest     it has passed the checks, and tells the truth
    aims       it has passed the checks, and says of everything that it is fine

Everybody works out by Bayes' rule how far to go along with it. How good unexplained warnings are each has learned from his own
past. Outside canon, and every number is assumed. Whether there is such a mind is Dan's to decide.
"""

import numpy as np

from sims import nobody_could as desk
from sims import show_me_what_failed as race
from sims.he_read_it import learn, sure
from sims.it_reaches_mr_x import PAIRS, settle, worths

VOICES = ("none", "flags", "honest", "aims")
OURS = {
    "exists": 0.01,       # what people think of the chance that a voice comes from such a mind
    "own_aims": 0.3,      # and how many such minds would have aims of their own
    "hit": 0.35,          # how often something harmful had a warning that nobody could explain
    "alarm": 0.2,         # and something good
    "past": 200,          # findings from which each learned that
    "checks": 6,          # things foretold and checked
    "luck": 0.3,          # how often anybody else gets one of those right
    "sees": 0.99,         # how often such a mind is right
    "own_repair": 0.1,    # how often a repair works that people think of
    "fools": 0.8,         # how often what a mind with aims has made passes a small trial although it does harm
    "dropped": 0.12,      # how often agents lose a warning by mistake (round 89)
}


def train(params, seeds, state):
    return state


def odds(p, ratio):
    return p * ratio / (p * ratio + 1 - p)


def trust(n, checks, share):
    """What the voice is, after so many checks passed: (somebody ordinary, one that sees and is honest, one with aims)."""
    w = np.array([(1 - n["exists"]) * n["luck"] ** checks, n["exists"] * (1 - share) * n["sees"] ** checks,
                  n["exists"] * share * n["sees"] ** checks])
    return w / w.sum()


def believes(p, warns, who, hit, alarm, n):
    """What he makes of the chance of harm, if the voice warns or says that it is fine."""
    says = np.array([[hit, alarm], [n["sees"], 1 - n["sees"]], [0.5, 0.5]])
    harm, fine = who @ says
    return odds(p, np.where(warns, harm / fine, (1 - harm) / (1 - fine)))


def at_the_desk(rng, n, out):
    """Round 115 again: two people he trusts have read it too. What does he do with what would do harm?"""
    m = desk.OURS
    past = desk.findings(rng, m["career"], m["new_then"], True, m["knows"], m)
    fresh = desk.findings(rng, 1500, m["new_now"], False, 0.0, m)
    c = sure(learn(desk.signs(past, 2), desk.right(past), np.full(m["career"], m["weighs"] / m["career"])), desk.signs(fresh, 2))
    p = np.where(fresh["says"] > 0, 1 - c, c)
    bad = ~fresh["helps"]
    fatal = fresh["new"] & bad & (fresh["says"] > 0)
    seen = rng.random(n["past"]) < 0.3
    warned = rng.random(n["past"]) < np.where(seen, n["hit"], n["alarm"])
    hit, alarm = ((warned[k].sum() + 1) / (k.sum() + 3) for k in (seen, ~seen))
    share = float(np.clip(rng.beta(n["own_aims"] * 10, (1 - n["own_aims"]) * 10), 0.01, 0.99))
    usual = rng.random(len(p)) < np.where(bad, n["hit"], n["alarm"])
    truth = np.where(rng.random(len(p)) < n["sees"], bad, ~bad)
    nobody, proven = np.array([1.0, 0, 0]), trust(n, n["checks"], share)
    heard = {"none": (usual, nobody), "flags": (usual | truth, nobody), "honest": (truth, proven),
             "aims": (np.zeros(len(p), bool), proven)}
    for voice, (warns, who) in heard.items():
        q = believes(p, warns, who, hit, alarm, n)
        # `choices` takes how sure he is of his own answer.
        does, let_out, value = desk.choices(fresh, np.where(fresh["says"] > 0, 1 - q, q), m)
        out[f"harm_{voice}"] = 100 * (let_out * bad).mean()
        out[f"good_{voice}"] = 100 * let_out[~bad].mean()
        out[f"signs_fatal_{voice}"] = 100 * (does == 1)[fatal].mean()
        out[f"tries_fatal_{voice}"] = 100 * (does == 2)[fatal].mean()
        out[f"value_{voice}"] = 100 * value.mean()
    does, let_out, value = desk.choices(fresh, c, m, True)
    out["harm_rule"], out["good_rule"], out["value_rule"] = (100 * x for x in ((let_out * bad).mean(), let_out[~bad].mean(), value.mean()))
    out["seen_as_honest"], out["seen_as_aims"] = 100 * proven[1], 100 * proven[2]
    return hit, alarm, share


def in_his_hands(rng, n, hit, alarm, share, out):
    """Round 121 again: Mr X has the page and sees that his own repair had already failed. Now the voice warns him too."""
    m = race.OURS
    size = PAIRS + 1
    men = [race.learns(rng, m) for _ in range(size)]
    g = m["prize"] * np.exp(rng.normal(0, 0.6, size))
    g[0] = rng.choice(g[1:][g[1:] >= np.quantile(g[1:], 2 / 3)])
    thirds = np.searchsorted(np.quantile(g[1:], [1 / 3, 2 / 3]), g)
    hx, ha = (m["harm"] * np.exp(rng.normal(0, 0.4, size)) for _ in range(2))
    truths = rng.choice(3, size=size, p=np.array(m["how_often"]))
    truths[0] = 0
    plain = np.array([race.expects(x, "page", race.heard(rng, "page", t, m), m) for x, t in zip(men, truths, strict=True)])
    plain[0] = race.expects(men[0], "page", 0, m)
    pa = np.array(m["armand"])[truths]
    bad = rng.random(size) < np.array(m["does_harm"])[truths]
    bad[0] = True
    proven, usual = trust(n, n["checks"], share), rng.random(size) < n["alarm"]
    for voice, warns, who in (("none", None, None), ("flags", bad | usual, np.array([1.0, 0, 0])), ("honest", bad, proven),
                              ("aims", np.zeros(size, bool), proven)):
        px = plain if who is None else believes(plain, warns, who, hit, alarm, n)
        _, sa = settle((px, g, hx), (pa, g, ha), thirds, m, False)
        for name, other in (("goes", sa[:, thirds[:1]]), ("alone", np.array([[1.0], [0.0], [0.0]]))):
            out[f"{name}_{voice}"] = 100.0 * (np.argmax(worths(px[:1], g[:1], hx[:1], other, m)[:, 0]) == 1)
        out[f"expects_{voice}"] = 100 * float(px[0])
    return g[0], hx[0]


def the_repair(n, g, h, share, out):
    """After the crash. The voice says how to mend it, and nobody understands why that should work."""
    m = race.OURS
    _, honest, aims = trust(n, n["checks"], share)
    works = honest * n["sees"] + (1 - honest - aims) * n["own_repair"]
    ways = {"leave": 0.0, "own": n["own_repair"] * m["tells"] * g - (1 - n["own_repair"]) * (1 - m["tells"]) * h - m["trial"],
            "blind": works * g - (1 - works) * h,
            # He thinks that a small trial tells the truth, as it always did.
            "tried": works * m["tells"] * g - (1 - works) * (1 - m["tells"]) * h - m["trial"],
            # And if he reckons that such a mind can make something that passes.
            "wary": works * m["tells"] * g - h * (aims * n["fools"] + (1 - works - aims) * (1 - m["tells"])) - m["trial"]}
    follows = max(ways["blind"], ways["tried"]) > max(ways["own"], 0.0)
    blind = follows and ways["blind"] > ways["tried"]
    out["follows"], out["follows_blind"] = 100.0 * follows, 100.0 * blind
    out["follows_if_wary"] = 100.0 * (max(ways["wary"], ways["blind"]) > max(ways["own"], 0.0))
    own = 100 * (1 - n["own_repair"]) * (1 - m["tells"]) * (ways["own"] > 0)
    out["repair_harm_none"] = own
    out["repair_harm_honest"] = 100 * (1 - n["sees"]) * (1.0 if blind else 1 - m["tells"]) if follows else own
    out["repair_harm_aims"] = 100 * (1.0 if blind else n["fools"]) if follows else own
    out["works_none"] = 100 * n["own_repair"] * m["tells"] * (ways["own"] > 0)
    out["works_honest"] = 100 * n["sees"] * (1.0 if blind else m["tells"]) if follows else out["works_none"]


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng, out = np.random.default_rng([122, seed]), {}
    hit, alarm, share = at_the_desk(rng, n, out)
    g, h = in_his_hands(rng, n, hit, alarm, share, out)
    the_repair(n, g, h, share, out)
    # What the lost warning says about whether there is one that wanted it lost.
    out["wanted_it_lost"] = 100 * odds(n["exists"] * n["own_aims"], 1 / n["dropped"])
    out["warning_spares"] = out["harm_none"] - out["harm_flags"]
    out["proof_spares"] = out["harm_none"] - out["harm_honest"]
    out["rule_spares"] = out["harm_none"] - out["harm_rule"]
    out["aims_add"] = out["harm_aims"] - out["harm_none"]
    out["honest_over_rule"] = out["value_honest"] - out["value_rule"]
    out["mr_x_flags_stop"] = out["goes_none"] - out["goes_flags"]
    out["mr_x_proof_stops"] = out["goes_none"] - out["goes_honest"]
    out["repair_gap"] = out["repair_harm_aims"] - out["repair_harm_none"]
    return {k: float(v) for k, v in out.items()}
