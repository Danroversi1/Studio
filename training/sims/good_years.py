"""The question on the ballot: the people change, and every year they vote on the one safe place in five.

Mr X's repair works, everywhere but in the one place in five that is kept able to do without it. Every year fifteen people decide whether
that is still worth its price. Some leave every year, and somebody new takes their place. GPT asked whether they lose what the disaster
meant. In the practice sums that mattered little. What mattered was what they are asked:

  for good   "Do we keep this for good, or give it up now?"
  one year   "Do we keep it one more year, or give it up now?"
  any time   the same people, who think through every date on which they could still give it up later

The people, what they believe, the world and the dice are the same for all three. Each question is weighed as well as it can be: what
keeping is worth, for that length of time, comes from the same earlier histories. A place that was given up isn't built again.

Whether the thing was beyond everybody, so that something may be left in it, nobody can ever show. Those who were there have an impression.
Some are right, some aren't, and they were in the same place, so they can be wrong together. What the new ones get depends on the handover:
everything, or the same retold, less exactly every time, or nothing. How much a first-hand or retold impression deserves they have all
learned from the same earlier histories. All of them take the quiet years for what they are worth, and all look equally far ahead.

How fast people come to need the thing follows real cases now (hospital records, smartphones), not rounds 130 to 134.
Every number is assumed unless said otherwise. Outside canon except that Mr X's repair works.
"""

import numpy as np

from . import another_event
from .another_event import ELSEWHERE, THING, view

OURS = {
    **another_event.OURS,
    "leans": 0.03,               # how fast people come to rely on it, between smartphones (0.02) and hospital records (0.05)
    "years": 30, "until": 15,    # how long we count, and for how many years they vote; whatever is left then is given up
    "ahead": 15,                 # how many years every council looks ahead, whatever year it is
    "fifth": 0.2, "takes": 12,   # how many places are kept able to do without it, and how many months until they are like all others, or back
    "council": 15, "leave": 0.15,
    "often": 0.5,                # how sure people are at the start that it was beyond everybody, and how often they are right
    "strength": 1.0,             # how far apart the impressions of the two kinds are
    "together": 0.7, "own": 1.0,   # how much of the impression everybody who was there shares, and how much is each one's own
    "retold": 0.8,               # how much less exact it gets with every retelling
    "rebuild": 0,                # 1: what was given up can be built again when they vote for it
    "earlier": 400,              # from how many earlier histories they have learned
    "worlds": 3000,
}
FOR_GOOD, ONE_YEAR, ANY_TIME = "for_good", "one_year", "any_time"
COMPLETE, TOLD, NOTHING = "complete", "told", "nothing"
SEEN = (0, 2, 4, 6, 8)


def years_lived(rng, s, beyond, keeps, n, worth, when=None):
    """All years, month by month, by the rules of round 133. keeps: year x world, whether the fifth is kept in that year."""
    k, months = len(beyond), 12 * n["years"]
    share = np.where(keeps[0], n["fifth"], 0.0)
    wide = np.minimum(s["wide"] + n["widely"] * (1 - s["wide"]), 1 - share)
    lean, broken = np.minimum(s["lean"], n["most"]), np.zeros(k)
    dice = rng.random((2, months, k))
    slow = rng.random(k) < np.where(beyond, n["slow_deep"], n["slow"])
    began, came, quiet, due = np.zeros((2, k), bool), np.zeros(k, int), np.full(k, float(months)), np.zeros(k)
    harm, net = np.zeros((months, k)), np.zeros((months, k))
    for t in range(months):
        year = t // 12
        # until something comes, the vote decides how many places have it; afterwards everybody has other worries
        step = n["fifth"] / n["takes"]
        goal = 1 - np.where(keeps[min(year, len(keeps) - 1)], n["fifth"], 0.0)
        calm = came == 0
        wide = np.where(calm & (t > 0), np.where(wide < goal, np.minimum(wide + step, goal), np.maximum(wide - step, goal)), wide)
        if t % n["every"] == 0:
            v = np.round(worth[view(t, np.ones(k, bool), came, quiet, {"broken": broken, "lean": lean, "wide": wide})], 9)
            due = np.where(~calm & (v[:, 1] < v[:, 0]) & (wide > 0), wide, 0.0)
        gone = np.minimum(due, np.maximum(n["hands"] - n["shared"] * broken * lean, 0) / lean)
        left = np.where(gone >= wide, 0.0, wide - gone)
        cost = n["back"] * gone * lean
        broken = np.where(gone > 0, broken * left / np.maximum(wide, 1e-12), broken)
        wide, due = left, due - gone
        if when is None:
            chance = np.where(began, n["again"], np.stack([slow * n["comes"], np.full(k, n["elsewhere"])]))
        else:
            chance = np.where(began, n["again"], 0.0)
            chance[THING] = np.where(t == when, 1.0, chance[THING])
        chance[THING] *= np.where(chance[THING] == 1, wide > 0, wide)
        now = dice[:, t] < chance
        began |= now
        event = now.any(0)
        broken = np.where(event, np.where(now[ELSEWHERE], 1.0, wide), broken)
        quiet = np.where(event & (came == 0), t, quiet)
        came += event
        cost += (broken + n["strikes"] * (1 - wide)) * lean * (1 + n["alone"] * wide)
        harm[t], net[t] = cost, cost - n["helps"] * np.maximum(wide - broken, 0) * lean
        lean = np.where(broken == 0, lean + n["leans"] * wide * lean * np.maximum(1 - lean / n["most"], 0), lean)
        broken = np.where(broken * (1 - n["heals"]) < 0.02, 0.0, broken * (1 - n["heals"]))
    return {"harm": harm, "net": net, "quiet": quiet, "came": came}


def draw(rng, starts, k):
    pick = rng.integers(0, len(starts["wide"]), k)
    return {x: v[pick] for x, v in starts.items()}


def worths(rng, starts, n, worth):
    """What it is worth, from each year on, to keep the fifth until a later year instead of giving it up now, among those still quiet then.

    Kind (ordinary, beyond everybody) x year x until when; the last column is for good."""
    k, last = n["worlds"], n["until"]
    out, calm = np.full((2, last, last + 2), -np.inf), np.zeros((2, last))
    for kind in (0, 1):
        s, seed, beyond = draw(rng, starts, k), int(rng.integers(1 << 30)), np.full(k, bool(kind))
        given_up = [*range(last + 1), last + 9]
        r = [years_lived(np.random.default_rng(seed), s, beyond, np.arange(last + 1)[:, None] < np.full(k, y), n, worth) for y in given_up]
        for y in range(last):
            still, span = r[-1]["quiet"] >= 12 * y, slice(12 * y, 12 * (y + n["ahead"]))
            calm[kind, y] = still.mean()
            for z in range(y + 1, last + 2):
                out[kind, y, z] = (r[y]["net"][span].sum(0) - r[z]["net"][span].sum(0))[still].mean()
    return out, calm


def impressions(rng, beyond, n):
    """What each of those who were there felt about it."""
    k = len(beyond)
    middle = np.where(beyond, n["strength"], -n["strength"]) / 2 + n["together"] * rng.normal(size=k)
    return middle[:, None] + n["own"] * rng.normal(size=(k, n["council"]))


def pull(values, beyond):
    """How much an impression of this kind has turned out to say, from earlier histories: slope and middle."""
    a, b = values[beyond], values[~beyond]
    spread = (a.var() * len(a) + b.var() * len(b)) / (len(a) + len(b))
    slope = (a.mean() - b.mean()) / max(spread, 1e-9)
    return slope, (a.mean() + b.mean()) / 2


def learned(rng, n, depth=8):
    """From earlier histories in which one person's impression is known, and how it turned out: how much to make of it after each retelling."""
    k = n["earlier"]
    beyond = rng.random(k) < 0.5      # as many of both, so that the weight doesn't hang on how rare one is
    z = impressions(rng, beyond, n)[:, 0]
    return np.array([pull(z + n["retold"] * np.sqrt(g) * rng.normal(size=k), beyond) for g in range(depth)])


def choices(question, y, last):
    """Until when they think of keeping it, if they keep it now."""
    return {FOR_GOOD: [last + 1], ONE_YEAR: [y + 1], ANY_TIME: list(range(y + 1, last + 2))}[question]


def votes(rng, beyond, question, n, worth, calm, said, how=TOLD, rule=None):
    """Year by year: whether the fifth is kept, whether most of them would keep it, and how many of those who were there are left.

    rule: "six" no vote for six years, "twice" it takes two majorities in a row, "twelve" it takes twelve of fifteen."""
    k, c, last = len(beyond), n["council"], n["until"]
    z = impressions(rng, beyond, n)
    level, there = np.zeros((k, c), int), np.ones((k, c), bool)
    keeps, kept, would, seen, before = np.zeros((last + 1, k), bool), np.ones(k, bool), np.zeros((last, k), bool), [], np.zeros(k, bool)
    for y in range(last):
        if y:
            new = rng.random((k, c)) < n["leave"]
            noise = rng.normal(size=(k, c))
            there &= ~new
            if how == TOLD:
                z = np.where(new, z + n["retold"] * noise, z)
                level = np.where(new, np.minimum(level + 1, len(said) - 1), level)
        says = said[level, 0] * (z - said[level, 1])
        if how == NOTHING:
            says = np.where(there, says, 0.0)
        p = n["often"] * calm[1, y] / (n["often"] * calm[1, y] + (1 - n["often"]) * calm[0, y])
        sure = 1 / (1 + np.exp(-(np.log(p / (1 - p)) + says)))
        until = choices(question, y, last)
        keep = (sure[..., None] * worth[1, y, until] + (1 - sure[..., None]) * worth[0, y, until]).max(-1) > 0
        against = (~keep).sum(1)
        would[y] = against * 2 < c
        stop = ~would[y]
        if y and rule == "six":
            stop = stop & (y >= 6)
        elif y and rule == "twelve":
            stop = against >= 12
        elif y and rule == "twice":
            stop = stop & before
        before = ~would[y]
        kept = ~stop if n["rebuild"] else kept & ~stop
        keeps[y] = kept
        seen.append(there.mean())
    return keeps, would, seen


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = np.random.default_rng([133, seed])
    starts = another_event.inherited(rng, {**n, "leans": another_event.OURS["leans"], "years": 4})
    after, _ = another_event.learns(rng, starts, {**n, "years": 4})
    rng = np.random.default_rng([135, seed])
    worth, calm = worths(rng, starts, n, after)
    said, base, k, last = learned(rng, n), int(rng.integers(1 << 30)), n["worlds"], n["until"]
    s, out = draw(rng, starts, k), {}

    def score(name, chosen):
        """chosen: for each kind, year x world, whether it is kept."""
        net = harm = 0.0
        for kind, share in ((0, 1 - n["often"]), (1, n["often"])):
            r = years_lived(np.random.default_rng([base, kind, 1]), s, np.full(k, bool(kind)), chosen[kind], n, after)
            net, harm = net + share * r["net"].sum(0).mean(), harm + share * r["harm"].sum(0).mean()
            out[f"net_{name}_{('ordinary', 'beyond')[kind]}"] = r["net"].sum(0).mean()
        out[f"net_{name}"], out[f"harm_{name}"] = net, harm
        return chosen

    def council(question, how=TOLD, rule=None):
        r = [votes(np.random.default_rng([base, kind]), np.full(k, bool(kind)), question, n, worth, calm, said, how, rule) for kind in (0, 1)]
        name = "_".join([question] + [x for x in (rule, how if how != TOLD else None) if x])
        score(name, [x[0] for x in r])
        for y in SEEN:
            out[f"kept_{name}_{y}"], out[f"kept_ordinary_{name}_{y}"] = 100 * r[1][0][y].mean(), 100 * r[0][0][y].mean()
            out[f"would_{name}_{y}"], out[f"there_{y}"] = 100 * r[1][1][y].mean(), 100 * r[1][2][y]
        return r

    for question in (FOR_GOOD, ONE_YEAR):
        for how, rule in ((TOLD, None), (COMPLETE, None), (NOTHING, None), (TOLD, "six"), (TOLD, "twice"), (TOLD, "twelve")):
            r = council(question, how, rule)
            if question == ONE_YEAR and how == TOLD and rule is None:
                # as many years as they kept it on average, but by the calendar and without a vote
                share = n["often"] * r[1][0].mean() + (1 - n["often"]) * r[0][0].mean()
                out["years_one_year"] = share * (last + 1)
                fixed = np.arange(last + 1)[:, None] < round(share * (last + 1))
                score("calendar", [np.repeat(fixed, k, 1)] * 2)
    council(ANY_TIME)
    score("never", [np.zeros((last + 1, k), bool)] * 2)
    score("always", [np.ones((last + 1, k), bool)] * 2)
    out["wording"] = out["kept_one_year_4"] - out["kept_for_good_4"]
    out["wording_saves"] = out["net_for_good"] - out["net_one_year"]
    out["any_time_saves"] = out["net_one_year"] - out["net_any_time"]
    out["beats_never"], out["beats_always"] = out["net_never"] - out["net_one_year"], out["net_always"] - out["net_one_year"]
    out["calendar_costs"] = out["net_calendar"] - out["net_one_year"]
    for question in (FOR_GOOD, ONE_YEAR):
        out[f"handover_{question}"] = out[f"net_{question}"] - out[f"net_{question}_complete"]
        for rule in ("six", "twice", "twelve"):
            out[f"{rule}_saves_{question}"] = out[f"net_{question}"] - out[f"net_{question}_{rule}"]
        out[f"drift_{question}"] = max(abs(out[f"would_{question}_{y}"] - out[f"kept_{question}_{y}"]) for y in SEEN)
    out["year_costs_ordinary"], out["year_worth_beyond"] = -worth[0, 0, 1], worth[1, 0, 1]
    return {x: float(np.round(v, 9)) for x, v in out.items()}
