"""The day it comes: how many do you let in?

Six years after Mr X's repair something happens that nobody can explain. Four places in five stand still. The fifth was kept able to do
without the repaired thing, and it still works. People from the other places ask to be let in: the fragile, who live only as long as
something runs, and the menders, who bring the other places back sooner if they have a place that works. Together they are eight of a
hundred. Nobody knows how many the fifth can bear, and if it is too many, it stops for everybody in it. Nobody knows either whether the
event will be over in weeks or last most of a year.

Every week those at the door decide how many may be inside. They know how much earlier safe places could bear, and there the readings told
the truth, if not exactly. Here the readings do so too, or they always show what is usual, whatever the limit is, until it gives way.

Whoever is at the door weighs what the readings say as well as it can be done, and takes the risk that turned out best in days they have
practised in their minds. In the good years the limit may have been tried out, with nobody depending on it, just before the day or six
years earlier.

Every number is assumed. Outside canon except that Mr X's repair works and that nobody can say what the event is.
"""

import numpy as np

OURS = {
    "fragile": 0.04, "menders": 0.04, "own": 0.01,   # those who ask, and the fragile who live in the fifth, of everybody
    "loss": 0.15, "safe": 0.01,  # how many of the fragile die in a week without anything that runs, and with it
    "rest": 0.002,               # what a week without it costs all the others, counted in lives
    "alone": 0.3,                # how much the menders get done without a place that works
    "short": 0.35, "long": 0.05,   # how much comes back in a week if all the menders have one
    "bears": 0.05, "spread": 0.6,  # how many guests such a place can bear: the middle, and how far they differ (log)
    "noise": 0.5,                # how far one week's reading is off (log)
    "changes": 0.1,              # how much of what a test showed is out of date after a year, so that after long enough it says nothing
    "earlier": 40,               # from how many earlier places they know this
    "weeks": 52, "worlds": 1500, "practice": 400,
}
GRID = np.linspace(np.log(0.004), np.log(0.5), 80)
HONEST, USUAL = "honest", "usual"
RISKS = [(a, b) for a in (0.005, 0.02, 0.05, 0.2) for b in (0.001, 0.01, 0.05)]   # in the first week, and in every later one
DEATHS = ("own", "guests", "refused", "after")


def knows(rng, n):
    """What earlier places have shown: the middle, how far they differ, and how far a reading is off."""
    limits = np.log(n["bears"]) + n["spread"] * rng.normal(size=n["earlier"])
    return {"middle": limits.mean(), "spread": limits.std(ddof=1), "noise": (n["noise"] * rng.normal(size=n["earlier"])).std()}


def bell(x, middle, width):
    return np.exp(-0.5 * ((x - middle) / width) ** 2)


def tried(limit, belief, top, step=0.01):
    """Loaded with one more in a hundred at a time, up to top, while nobody depends on it. What gives way is mended."""
    held = np.minimum(np.floor(np.exp(limit) / step) * step, top)
    gives = np.where(held >= top, np.inf, held + step)
    size = np.exp(GRID)
    seen = belief * ((size >= held[:, None] - 1e-12) & (size < gives[:, None]))
    lost = seen.sum(1) < 1e-12       # between two points of the grid
    seen[lost] = bell(GRID, limit[lost][:, None], 0.06)
    return seen / seen.sum(1, keepdims=True)


def grows_old(rng, limit, belief, years, middle, spread, known, n):
    """The place changes. All places together stay as different as they were, so an untested one is no worse off for it."""
    stays = np.exp(-n["changes"] * years)
    if stays == 1:
        return limit, belief
    new = (1 - stays**2) ** 0.5
    blur = bell(GRID[:, None], known["middle"] + stays * (GRID - known["middle"]), max(new * known["spread"], 0.03))
    return middle + stays * (limit - middle) + new * spread * rng.normal(size=len(limit)), belief @ (blur / blur.sum(0)).T


def before(rng, middle, spread, k, known, n, test=None, years=0):
    """The limits of k places, and what those at the door believe about each on the morning of the day."""
    limit = middle + spread * rng.normal(size=k)
    belief = np.tile(bell(GRID, known["middle"], known["spread"]), (k, 1))
    belief /= belief.sum(1, keepdims=True)
    if test:
        belief = tried(limit, belief, test)
        limit, belief = grows_old(rng, limit, belief, years, middle, spread, known, n)
    return limit, belief


def day(rng, limit, belief, speed, risk, known, n, readings=HONEST, doubt=0.0, fixed=None, first="fragile"):
    """From the day it comes until a year later. doubt: how sure they are at the start that the readings only show what is usual."""
    k, size = len(limit), np.exp(GRID)
    down, left, own, up = np.ones(k), np.full(k, n["fragile"]), np.full(k, n["own"]), np.ones(k, bool)
    trust, dont = belief * (1 - doubt), belief * doubt
    dead, others, most = {x: np.zeros(k) for x in DEATHS}, np.zeros(k), np.zeros(k)
    for t in range(n["weeks"]):
        need = left * down
        if fixed is None:
            at = (((trust + dont).cumsum(1)) < risk[t > 0]).sum(1)
            want = np.where(at > 0, size[np.maximum(at - 1, 0)], 0.0)
        else:
            want = np.full(k, fixed)
        want = np.where(up, np.minimum(want, need + n["menders"]), 0.0)
        up &= ~(want > np.exp(limit))
        inside = np.where(up, want, 0.0)
        most = np.maximum(most, inside)
        if first == "fragile":
            safe = np.minimum(need, inside)
            busy = np.minimum(n["menders"], inside - safe)
        else:
            busy = np.minimum(n["menders"], inside)
            safe = np.minimum(need, inside - busy)
        for name, x in (("own", np.where(up, n["safe"], n["loss"] * down) * own), ("guests", n["safe"] * safe),
                        ("refused", np.where(up, n["loss"] * (need - safe), 0.0)), ("after", np.where(up, 0.0, n["loss"] * need))):
            dead[name] += x
            if name == "own":
                own = own - x
            else:
                left = left - x
        others += n["rest"] * down * (0.8 + 0.2 * ~up)
        down = down * (1 - np.minimum(speed * (busy + n["alone"] * (n["menders"] - busy)) / n["menders"], 0.95))
        # what they see: it held so many, and what the instruments say
        held = np.where((up & (inside > 0))[:, None], size >= inside[:, None] - 1e-12, True)
        says = (limit if readings == HONEST else known["middle"]) + n["noise"] * rng.normal(size=k)
        trust = trust * held * bell(GRID, says[:, None], known["noise"])
        dont = dont * held * bell(says, known["middle"], known["noise"])[:, None]
        total = np.maximum((trust + dont).sum(1, keepdims=True), 1e-300)
        trust, dont = trust / total, dont / total
    out = {x: 100 * v.mean() for x, v in dead.items()}
    out["deaths"] = sum(out[x] for x in DEATHS)
    return {**out, "cost": out["deaths"] + 100 * others.mean(), "falls": 100 * (1 - up.mean()), "let_in": 100 * most.mean()}


def both(seed, k, middle, spread, known, n, test=None, years=0, **how):
    """Half the events are over in weeks, half last most of a year. The same places and dice for every rule."""
    seen = []
    for i, speed in enumerate(("short", "long")):
        rng = np.random.default_rng([seed, i])
        limit, belief = before(rng, middle, spread, k, known, n, test, years)
        seen.append(day(rng, limit, belief, n[speed], known=known, n=n, **how))
    return {x: (seen[0][x] + seen[1][x]) / 2 for x in seen[0]}


def practises(seed, known, n, doubt=0.0, **how):
    """The risk that turns out best in days as they imagine them, from what they know."""
    def cost(risk):
        return sum(w * both(seed, n["practice"], known["middle"], known["spread"], known, n, risk=risk, doubt=doubt, readings=r, **how)["cost"]
                   for w, r in ((1 - doubt, HONEST), (doubt, USUAL)) if w)
    return min(RISKS, key=cost)


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = np.random.default_rng([136, seed])
    known = knows(rng, n)
    practice, real = (int(x) for x in rng.integers(1 << 30, size=2))
    out = {}

    def score(name, **how):
        r = both(real, n["worlds"], np.log(n["bears"]), n["spread"], known, n, **how)
        out.update({f"{x}_{name}": v for x, v in r.items()})
        return r

    ask = n["fragile"] + n["menders"]
    score("shut", risk=None, fixed=0.0)
    score("all", risk=None, fixed=ask)
    numbers = np.arange(1, 9) / 8 * ask
    best = min(numbers, key=lambda x: both(practice, n["practice"], known["middle"], known["spread"], known, n, risk=None, fixed=x)["cost"])
    score("number", risk=None, fixed=best)
    risk = practises(practice, known, n)
    score("watch", risk=risk)
    score("menders_first", risk=practises(practice, known, n, first="menders"), first="menders")
    score("usual", risk=risk, readings=USUAL)
    careful = {x: score(f"usual_{x}", risk=(x, x), readings=USUAL)["deaths"] for x in (0.001, 0.005, 0.02, 0.05)}
    score("none", risk=practises(practice, known, n, doubt=1.0), readings=USUAL, doubt=1.0)
    doubts = practises(practice, known, n, doubt=0.5)
    for r in (HONEST, USUAL):
        score(f"doubt_{r}", risk=doubts, readings=r, doubt=0.5)
        for name, top, years in (("fresh", ask, 0), ("half", ask / 2, 0), ("old", ask, 6)):
            score(f"{name}_{r}", risk=practises(practice, known, n, test=top, years=years), readings=r, test=top, years=years)
    d = {x[7:]: v for x, v in out.items() if x.startswith("deaths_")}
    out |= {
        "shut_costs": d["shut"] - d["watch"], "all_costs": d["all"] - d["watch"], "number_costs": d["number"] - d["watch"],
        "menders_first_cost": d["menders_first"] - d["watch"], "usual_costs": d["usual"] - d["watch"],
        "care_saves": d["usual"] - min(careful.values()), "worse_than_none": d["usual"] - d["none"],
        "doubt_costs": d["doubt_honest"] - d["watch"], "doubt_saves": d["usual"] - d["doubt_usual"],
    }
    for name in ("fresh", "half", "old"):
        out |= {f"{name}_saves": d["watch"] - d[f"{name}_honest"], f"{name}_saves_usual": d["usual"] - d[f"{name}_usual"]}
    out["risk_first"], out["risk_later"] = risk
    return {x: float(np.round(v, 9)) for x, v in out.items()}
