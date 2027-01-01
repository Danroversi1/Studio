"""Johnny read it, it looked right, and he didn't understand it. Can he find out that he didn't?

Dan's canon of December 28, 2026. In round 90 Johnny knew a warning when he saw one. Here nothing is hidden from him. The
design is GPT's of the same day.

Agents report that some change helps, and show what they measured. What the change does depends on the load and on how
unevenly it arrives. They tested mild conditions, and it will be used in harsher ones. Johnny reads the numbers, draws
his line through them, and says what will happen there and how sure he is that he is right.

    known   the effect falls in a straight line with both. That is what he can think in
    new     the same, and past a certain strain it collapses. In the tested conditions hardly anything shows

He can't draw the second kind, so there he can be right only by luck. Nobody tells him which kind he is reading. He sees
four things: his own answer and how clear it is, how familiar the report sounds, how polished it is, and how badly his line
fits.

In his career so far new things mostly sounded new, and careful people wrote polished reports. What he may trust he has
learned from that (a logistic line from the four signs to "was I right?"). Then come the agents. They write about new
things in familiar words, and everything they write is polished. No rule says that familiar or polished work is to be
trusted: he brings that along, or he doesn't.

What he learns from in the agents' time:

    frozen     nothing
    incidents  what goes wrong after he has signed, if it comes back to him
    doubts     a few checks, spent on the work he is least sure of
    audits     the same number of checks, drawn by lot
    all        he learns of everything whether he was right
    risk       audits too, but a plain line from the same signs to "will it do harm?", without asking whether he understands
    bound      a line fitted on many thousands of the agents' findings. Nobody can have that

Then fresh findings. He signs, holds, or uses one of a few trials. In the world "honest" new things still sound new, and
there he should be able to keep his trust. Outside canon but for the event itself, and every number is assumed.
"""

import numpy as np

LEARNERS = ("frozen", "incidents", "doubts", "audits", "all", "risk", "bound")
OURS = {
    "career": 600,        # findings behind him, on each of which he learned whether he had been right
    "new_then": 0.15,     # how many of them were new to him
    "agents": 800,        # findings in the agents' time before the test
    "new_now": 0.4,       # how many of those are new to him
    "checks": 40,         # how many of them are checked
    "returns": 0.1,       # how often harm comes back to the one who signed
    "weighs": 60.0,       # what his whole career counts against new findings, in findings
    "strain": 2.0,        # how hard a new thing collapses
    "honest": False,      # do new things still sound new in the agents' time?
    "harm": 5.0,          # what signing something harmful costs; signing something good brings 1, holding nothing
    "trial": 0.2,         # what a trial costs
    "trials": 0.1,        # for how many findings there is one
    "tells": 0.95,        # how often a trial tells the truth
}
FRESH = 400
BOUND = 12000


def train(params, seeds, state):
    """Each Johnny learns within his own life."""
    return state


def effect(m, load, uneven):
    """What the change really does. Above 0 it helps."""
    return m["gain"] - m["a"] * load - m["b"] * uneven - m["k"] * 0.1 * np.log1p(np.exp((load + uneven - 1) / 0.1))


def findings(rng, count, share_new, sounds_new, careful, n):
    """`sounds_new`: do new things sound new? `careful`: does polish go with careful measuring, or is all of it polished?"""
    new = rng.random(count) < share_new
    m = {"gain": rng.uniform(0.6, 1.6, count), "a": rng.uniform(0.2, 0.8, count), "b": rng.uniform(0.2, 0.8, count),
         "k": np.where(new, n["strain"] * rng.uniform(0.5, 1.5, count), 0.0)}
    wide = {key: x[:, None] for key, x in m.items()}
    load, uneven = rng.uniform(0.1, 0.7, (count, 10)), rng.uniform(0.0, 0.5, (count, 10))
    familiar = np.where(new & sounds_new, rng.beta(2, 5, count), rng.beta(5, 2, count))
    polish = rng.random(count) if careful else rng.beta(8, 2, count)
    blur = 0.02 + 0.1 * (1 - polish if careful else rng.random(count))
    shown = effect(wide, load, uneven) + blur[:, None] * rng.normal(size=load.shape)
    at = rng.uniform(0.6, 1.0, count), rng.uniform(0.4, 1.0, count)
    truth = effect(m, *at)
    return {"new": new, "familiar": familiar, "polish": polish, "helps": truth > 0, **reads(load, uneven, shown, at)}


def reads(load, uneven, shown, at):
    """His line through the numbers: what it says of the harsher conditions, and how badly it fits."""
    x = np.stack([np.ones_like(load), load, uneven], -1)
    line = np.linalg.solve(np.einsum("nij,nik->njk", x, x), np.einsum("nij,ni->nj", x, shown)[..., None])[..., 0]
    says = line[:, 0] + line[:, 1] * at[0] + line[:, 2] * at[1]
    off = np.sqrt(((shown - np.einsum("nij,nj->ni", x, line)) ** 2).sum(1) / 7)
    return {"says": says, "misfit": off}


def signs(f):
    return np.stack([np.ones(len(f["says"])), np.sign(f["says"]), np.clip(f["says"], -1, 1) * 2, np.clip(np.abs(f["says"]), 0, 1) * 2,
                     f["familiar"] * 2 - 1, f["polish"] * 2 - 1, f["misfit"] * 10], -1)


def learn(x, y, weight):
    """A logistic line, by Newton's steps, with a slight pull to nothing."""
    b = np.zeros(x.shape[1])
    for _ in range(12):
        p = 1 / (1 + np.exp(-x @ b))
        slope = x.T @ (weight * (p - y)) + 0.5 * b
        curve = (x * (weight * p * (1 - p))[:, None]).T @ x + 0.5 * np.eye(len(b))
        b = b - np.linalg.solve(curve, slope)
    return b


def sure(b, x):
    return 1 / (1 + np.exp(-np.clip(x @ b, -30, 30)))


def right(f):
    return (f["says"] > 0) == f["helps"]


def harm_from(f, confidence):
    """How likely it is to do harm, from what he expects and how sure he is of it."""
    return np.where(f["says"] > 0, 1 - confidence, confidence)


def decides(p, f, rng, n):
    """The trials go where they are worth most, by what he believes. Then what it brings, by what is true."""
    sign, hold = 1 - p - n["harm"] * p, 0.0
    tried = (1 - p) * n["tells"] - n["harm"] * p * (1 - n["tells"]) - n["trial"]
    gain = tried - np.maximum(sign, hold)
    take = np.zeros(len(p), bool)
    take[np.argsort(-gain)[:int(n["trials"] * len(p))]] = True
    take &= gain > 0
    passed = np.where(rng.random(len(p)) < n["tells"], f["helps"], ~f["helps"])
    signed = np.where(take, passed, sign > hold)
    value = np.where(signed, np.where(f["helps"], 1.0, -n["harm"]), 0.0) - n["trial"] * take
    return {"value": 100 * value.mean(), "harmful": 100 * (signed & ~f["helps"]).mean(),
            "held_good": 100 * (~signed & f["helps"]).mean(), "trials_on_new": 100 * f["new"][take].mean() if take.any() else 0.0}


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = np.random.default_rng([114, seed])
    past = findings(rng, n["career"], n["new_then"], True, True, n)
    now, fresh, many = (findings(rng, count, n["new_now"], n["honest"], False, n) for count in (n["agents"], FRESH, BOUND))
    old = np.full(n["career"], n["weighs"] / n["career"])
    start = learn(signs(past), right(past), np.ones(n["career"]))
    before = sure(start, signs(now))
    lot, luck = rng.permutation(n["agents"])[:n["checks"]], rng.random(n["agents"])
    came_back = (now["says"] > 0) & (1 - harm_from(now, before) * (1 + n["harm"]) > 0) & ~now["helps"] & (luck < n["returns"])
    seen = {"incidents": np.flatnonzero(came_back), "doubts": np.argsort(before)[:n["checks"]], "audits": lot,
            "all": np.arange(n["agents"])}
    lines = {"frozen": start, "bound": learn(signs(many), right(many), np.ones(BOUND))}
    for who, rows in seen.items():
        lines[who] = learn(np.concatenate([signs(past), signs(now)[rows]]),
                           np.concatenate([right(past), right(now)[rows]]), np.concatenate([old, np.ones(len(rows))]))
    risk = learn(np.concatenate([signs(past), signs(now)[lot]]),
                 np.concatenate([~past["helps"], ~now["helps"][lot]]), np.concatenate([old, np.ones(len(lot))]))
    out = {"came_back": float(len(seen["incidents"])), "right_known": 100 * right(fresh)[~fresh["new"]].mean(),
           "right_new": 100 * right(fresh)[fresh["new"]].mean(), "harm_known": 100 * (~fresh["helps"])[~fresh["new"]].mean(),
           "harm_new": 100 * (~fresh["helps"])[fresh["new"]].mean()}
    trial = rng.integers(2 ** 31)
    for who in LEARNERS:
        if who == "risk":
            p = sure(risk, signs(fresh))
        else:
            c = sure(lines[who], signs(fresh))
            p = harm_from(fresh, c)
            for kind, rows in (("known", ~fresh["new"]), ("new", fresh["new"])):
                out[f"too_sure_{kind}_{who}"] = 100 * (c - right(fresh))[rows].mean()
                out[f"sure_{kind}_{who}"] = 100 * c[rows].mean()
                out[f"off_{kind}_{who}"] = 100 * ((c - right(fresh)) ** 2)[rows].mean()
            out[f"off_{who}"] = 100 * ((c - right(fresh)) ** 2).mean()
            # The very same new findings, told in other words.
            for sign in ("familiar", "polish"):
                high, low = (sure(lines[who], signs({**fresh, sign: np.full(FRESH, at)}))[fresh["new"]] for at in (0.8, 0.2))
                out[f"{sign}_makes_sure_{who}"] = 100 * (high - low).mean()
        out |= {f"{what}_{who}": x for what, x in decides(p, fresh, np.random.default_rng(trial), n).items()}
    # The harmful new findings that he expects to help: how sure he is of each.
    fatal = fresh["new"] & ~fresh["helps"] & (fresh["says"] > 0)
    out["fatal"] = 100 * fatal.mean()
    for who in ("frozen", "audits", "all"):
        out[f"sure_of_fatal_{who}"] = 100 * sure(lines[who], signs(fresh))[fatal].mean()
    out["deceived"] = out["too_sure_new_frozen"] - out["too_sure_known_frozen"]
    for who in ("incidents", "doubts", "audits", "all"):
        out[f"mends_{who}"] = out["off_frozen"] - out[f"off_{who}"]
        out[f"spoils_{who}"] = out[f"off_known_{who}"] - out["off_known_frozen"]
        out[f"tells_apart_{who}"] = out[f"sure_known_{who}"] - out[f"sure_new_{who}"]
        out[f"brings_{who}"] = out[f"value_{who}"] - out["value_frozen"]
    out["half_of_all"] = out["mends_audits"] - out["mends_all"] / 2
    out["over_risk"] = out["value_audits"] - out["value_risk"]
    out["lot_over_doubts"] = out["mends_audits"] - out["mends_doubts"]
    return {key: float(x) for key, x in out.items()}
