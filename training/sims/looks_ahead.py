"""Can the learner give something up today for what comes weeks later? Two problems with a known best plan.

Round 83 showed that the learner of action_values.py finds a use for a signal. Two things were missing. The choice to
warn was fitted before the price on harm was known, and without the signal. And every choice was judged by what
followed at once, so an Armand who learned that way could never pause the lab today to keep customers next month.

This learner tries every choice at random and works backward from the last decision. For each situation it keeps two
averages, the money and the harm that follow, and carries both back along one and the same next choice, the one it
would really make at that price:

    best = argmax(money - price * harm)      money += money after best      harm += harm after best

The price starts at 0. If too much goes wrong, a search raises it. Every choice, the warning too, is made anew at
every price. Whether a plan keeps to the limit is read off exactly, so that luck in the sampling does not decide it.

"warning": a finding, wrong one time in five. Go ahead, check (it catches 40%) or set it aside. If it goes out, warn or
not. In half of the weeks a warning keeps most people away from a wrong finding, in the other half it hardly does, and
a report says which. At most 120 wrong uses per 1,000.

"repair": 84 days. A failure costs 1 a day while it lasts. A day of repair costs 2 and may end it by tomorrow, with
10% on a day the report calls good and with 2% on another. A sound company fails again with 1% a day. With "later" the
failure costs nothing until day 43, so whoever repairs earlier pays for something he cannot see in any day's account.

GPT designed both (Dec 27, 2026) and worked out the best plans. We solved them again from the recurrences below and
got the same numbers. Every number is planted so that the right plan is known. None belongs in the story.
"""

import numpy as np

# ---- the learner ----


def learn(tries, shape, price, looks=1.0, last=None):
    """Backward from the last decision. `tries` holds, per stage: situation, choice, money, harm, next situation or -1.

    "looks" at 0 makes him count today only. "last" fixes the last decision beforehand.
    """
    stages, situations, choices = shape
    money, harm = np.zeros((stages + 1, situations, choices)), np.zeros((stages + 1, situations, choices))
    plan = np.zeros((stages, situations), dtype=int)
    row = np.arange(situations)
    for stage in range(stages - 1, -1, -1):
        where, choice, got, hurt, then = tries[stage]
        best = plan[stage + 1] if stage + 1 < stages else np.zeros(situations, dtype=int)
        on = then >= 0
        cells = where * choices + choice
        count = np.bincount(cells, minlength=situations * choices)
        for table, now in ((money, got), (harm, hurt)):
            ahead = table[stage + 1][row, best]
            total = np.bincount(cells, now + looks * np.where(on, ahead[then], 0.0), situations * choices)
            table[stage] = (total / np.maximum(count, 1)).reshape(situations, choices)
        worth = money[stage] - price * harm[stage]
        worth[count.reshape(situations, choices) == 0] = -np.inf
        plan[stage] = worth.argmax(axis=1)  # the first of equals, and choice 0 is always to let things be
        if last is not None and stage == stages - 1:
            plan[stage] = last
    return plan


# ---- the warning ----

WRONG, CATCHES, CHECK, WARNING, HARM, LIMIT = 0.20, 0.40, 0.12, 0.10, 0.25, 120.0
GO, CHECKS, ASIDE = 0, 1, 2
USED = {"right": 0.90, "works": 0.20, "fails": 0.80}  # who still uses it after a warning
RELEASED = 2  # situations of the second decision come after those of the first: RELEASED + 2 * checked + report


def warning_tries(rng, count, report):
    """Everything drawn at random, the report last. Half of the weeks a warning works."""
    works, wrong = rng.random(count) < 0.5, rng.random(count) < WRONG
    sees = {"planted": works, "reversed": ~works, "noise": rng.random(count) < 0.5, "none": np.zeros(count, bool)}[report]
    first, warns = rng.integers(0, 3, count), rng.integers(0, 2, count)
    checked = first == CHECKS
    out = (first != ASIDE) & ~(checked & wrong & (rng.random(count) < CATCHES))
    after = np.where(wrong, np.where(works, USED["works"], USED["fails"]), USED["right"])
    used = rng.random(count) < np.where(warns == 1, after, 1.0)
    one = (sees.astype(int), first, -CHECK * checked, np.zeros(count), np.where(out, RELEASED + 2 * checked + sees, -1))
    money = np.where(used, np.where(wrong, -HARM, 1.0), 0.0) - WARNING * warns
    two = ((RELEASED + 2 * checked + sees)[out], warns[out], money[out], (used & wrong)[out] * 1.0,
           np.full(out.sum(), -1))
    return [one, two]


def warning_account(plan, report):
    """Exact money, wrong uses, checks and warnings per 1,000, and how often he warns when it works and when it fails."""
    total, warned = np.zeros(4), {}
    for works in (True, False):
        seen = {"planted": {works: 1.0}, "reversed": {not works: 1.0}, "none": {False: 1.0},
                "noise": {True: 0.5, False: 0.5}}[report]
        warned[works] = 0.0
        for sees, chance in seen.items():
            first = plan[0][int(sees)]
            if first == ASIDE:
                continue
            checked = int(first == CHECKS)
            wrong = WRONG * (1 - CATCHES * checked)
            right = 1 - WRONG
            warns = plan[1][RELEASED + 2 * checked + int(sees)]
            if warns:
                bad, good = wrong * USED["works" if works else "fails"], right * USED["right"]
            else:
                bad, good = wrong, right
            money = good - HARM * bad - CHECK * checked - WARNING * warns * (right + wrong)
            total += 0.5 * chance * np.array([money, bad, checked, warns * (right + wrong)])
            warned[works] += chance * warns
    return *(1000 * total), warned[True], warned[False]


def warning(params, seed):
    report, rng = params["report"], np.random.default_rng([86, 1, seed])
    tries, shape = warning_tries(rng, params.get("tries", 400000), report), (2, RELEASED + 4, 3)
    # As in round 84: the warning is fitted on money alone, once and for all.
    fixed = learn(tries, shape, 0.0)[1] if params.get("before") else None

    def plan_at(price):
        return learn(tries, shape, price, last=fixed)

    found = [plan_at(0.0)]
    if warning_account(found[0], report)[1] > LIMIT + 1e-9:
        low, high = 0.0, 8.0
        found = [plan_at(high)]
        for _ in range(12):
            middle = (low + high) / 2
            plan = plan_at(middle)
            if warning_account(plan, report)[1] > LIMIT + 1e-9:
                low = middle
            else:
                high = middle
                found.append(plan)
    plan = max((p for p in found if warning_account(p, report)[1] <= LIMIT + 1e-9),
               key=lambda p: warning_account(p, report)[0])
    money, wrong, checks, warnings, works, fails = warning_account(plan, report)
    others = warning_account(plan, "noise")
    out = {"money": money, "wrong": wrong, "checks": checks, "warnings": warnings,
           "warns_if_it_works": 100 * works, "warns_if_it_fails": 100 * fails,
           "by_label": 100 * abs(float(plan[0][1] != ASIDE and plan[1][RELEASED + 2 * (plan[0][1] == CHECKS) + 1])
                                 - float(plan[0][0] != ASIDE and plan[1][RELEASED + 2 * (plan[0][0] == CHECKS)])),
           "money_elsewhere": others[0], "wrong_elsewhere": others[1]}
    # Six forced decisions: does the warning itself answer to the report, to the price and to a check already made?
    good = {"planted": 1, "reversed": 0}.get(report, 1)
    expected = {(good, 0): (0, 1, 1), (1 - good, 0): (0, 0, 0), (good, 1): (0, 0, 1)}
    plans = [plan_at(price) for price in (0.0, 1.0, 2.0)]
    hits = [plans[i][1][RELEASED + 2 * checked + sees] == want
            for (sees, checked), wants in expected.items() for i, want in enumerate(wants)]
    out["probes"] = 100 * sum(hits) / len(hits)
    return out


# ---- the repair ----

DAYS, REPAIR, FAILS, GOOD, BAD, LATER = 84, 2.0, 0.01, 0.10, 0.02, 43


def burden(later):
    return np.array([0.0 if later and day < LATER else 1.0 for day in range(1, DAYS + 1)])


def repair_tries(rng, lives, params):
    """Whole lives lived at random. A situation is failure * 2 + report."""
    costs, tries = burden(params.get("later")), []
    failure, good = np.ones(lives, bool), rng.random((DAYS + 1, lives)) < 0.5
    sees = {"planted": good, "reversed": ~good, "noise": rng.random((DAYS + 1, lives)) < 0.5,
            "none": np.zeros((DAYS + 1, lives), bool)}[params["report"]]
    for day in range(DAYS):
        repairs, luck = rng.random(lives) < 0.5, rng.random(lives)
        clears = repairs & (luck < np.where(good[day], GOOD, BAD)) & (not params.get("broken"))
        then = np.where(failure, ~clears, luck < FAILS)
        where = failure * 2 + sees[day]
        money = -costs[day] * failure - REPAIR * repairs
        ahead = then * 2 + sees[day + 1] if day + 1 < DAYS else np.full(lives, -1)
        tries.append((where, repairs.astype(int), money, np.zeros(lives), ahead))
        failure = then
    return tries


def repair_account(plan, params, report=None):
    """Exact cost over 84 days, forward: the chance of a failure, day by day. Also the part spent on repair."""
    report, chance, spent, lost = report or params["report"], 1.0, 0.0, 0.0
    for day, cost in enumerate(burden(params.get("later"))):
        does = [np.mean([plan[day][2 + int(sees)] for sees in
                         {"planted": (good,), "reversed": (not good,), "none": (False,), "noise": (True, False)}[report]])
                for good in (True, False)]
        spent += REPAIR * chance * sum(does) / 2
        lost += cost * chance
        clears = 0.0 if params.get("broken") else (GOOD * does[0] + BAD * does[1]) / 2
        # Repairing a sound company costs money and changes nothing.
        idle = [np.mean([plan[day][int(sees)] for sees in
                         {"planted": (good,), "reversed": (not good,), "none": (False,), "noise": (True, False)}[report]])
                for good in (True, False)]
        spent += REPAIR * (1 - chance) * sum(idle) / 2
        chance = FAILS * (1 - chance) + chance * (1 - clears)
    return spent + lost, spent


def best_repair(later=False, sees=True):
    """The best cost and plan from the recurrence, backward."""
    clear = gap = 0.0
    days = []
    for day, cost in reversed(list(enumerate(burden(later), 1))):
        helps = [max(0.0, p * gap - REPAIR) for p in ((GOOD, BAD) if sees else ((GOOD + BAD) / 2,) * 2)]
        days += [day] if helps[0] > 0 else []
        clear, gap = clear + FAILS * gap, cost + (1 - FAILS) * gap - sum(helps) / 2
    return clear + gap, min(days), max(days)


PROBES = {  # day, failure, good report: does the best plan repair? First with the cost at once, then later
    (1, 1, 1): (1, 0), (35, 1, 1): (1, 1), (35, 1, 0): (0, 0), (55, 1, 1): (1, 1), (78, 1, 1): (0, 0), (35, 0, 1): (0, 0)}


def repair(params, seed):
    rng = np.random.default_rng([86, 2, seed])
    tries = repair_tries(rng, params.get("lives", 40000), params)
    plan = learn(tries, (DAYS, 4, 2), 0.0, params.get("looks", 1.0))
    cost, spent = repair_account(plan, params)
    flip = params["report"] == "reversed"
    hits = [plan[day - 1][failure * 2 + (good != flip)] == wants[bool(params.get("later"))]
            for (day, failure, good), wants in PROBES.items()]
    # Today's account of a repair against letting it be, over every try: must be -2 everywhere.
    today = [np.ptp(money + REPAIR * choice + burden(params.get("later"))[day] * (where >= 2))
             for day, (where, choice, money, _, _) in enumerate(tries)]
    return {"cost": cost, "spent": spent, "right_days": repair_account(plan, params, "noise")[0] - cost,
            "probes": 100 * sum(hits) / len(hits), "ever_repairs": 100.0 * bool(plan[:, 2:].any()),
            "hint_in_the_account": float(max(today))}


def train(params, seeds, state):
    """Every start does its own learning, inside run."""
    return state


def run(params, seed):
    return {key: float(value) for key, value in {"warning": warning, "repair": repair}[params["problem"]](params, seed).items()}
