"""Does Armand learn when a check is worth ordering?

GPT wrote the design (rounds/r82-sense-of-control/registration.md). Armand can order a check, but in some months the
team finds what is wrong three times out of four and in others only once. He can't see which it is. Once a week the
team tests a finding with a known mistake, and he hears whether they caught it. From those reports he gets a belief,
by Bayes' rule, that starts afresh every four weeks. What he does with it is learned: four of his 39 weights carry it,
all of them in the choice to check, and they may be zero or have either sign.

He is under a mandate: as much return as he can get with no more than so many wrong findings in use. Otherwise a wrong
finding costs him too little for a check to pay, and nothing is at stake.

- R hears the reports as they come. M has learned with them and then hears nothing. U has learned without them.
- S0 to S7 hear the same reports with the four-week blocks in another order. The checks themselves stay as they were.

A check that finds nothing out leaves everything as if he had gone ahead, except that it cost 0.15 and seven days.
Mistakes cost what they did in round 81, warned or not. No mood works on anybody. Outside canon.
"""

import copy
import functools
import hashlib
import json
import os
import random
from concurrent.futures import ProcessPoolExecutor

import numpy

from . import at_work
from .cost_of_being_wrong import (
    CHANNELS,
    CHECK,
    INQUIRY,
    SMALLEST,
    SUSPENDS,
    WAITS,
    WARNING,
    WINS,
    answers,
    direct,
    expected,
    forecast,
    receipt,
    severity,
    terms,
)
from .launch_weeks import WEEK
from .responsibility import CHOICES, PAST, tally
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel
from .the_middle import NUMBERS, listens
from .the_moment import QUIET

WAIT, WEEKS, BLOCK, BLOCKS, MARKED = 224, 32, 4, 8, 8  # days, weeks, weeks in a block, blocks, marked weeks
LOW, HIGH, COMES_OUT, EXPOSED, PUSH, CRITICAL = 0.25, 0.75, 0.10, 0.0025, 3.33, 0.10
CLOCKS, WEIGHTS = ("Q", "C", "T", "S", "F"), {"Q": 0.5, "C": 0.25, "T": 0.25}
INPUTS, SIZE, CONTROL, STARTS, COPIES = 11, 39, slice(22, 26), (0, 1, 2, 3), 8
PROBES, PER, NAME = (0.30, 0.70), 1000.0, "sense_of_control"
SOCIETIES = (40, 60)
SHUFFLED = tuple(f"S{i}" for i in range(COPIES))


class Lab:
    """lab_env.Lab, where a check of Armand's may find nothing out. The chain then goes on as if he had relied."""

    def __init__(self, n):
        self.n = dict(n)
        self.record = {who: [2.0, 2.0] for who, _, _ in LINKS}
        self.warned = {who: [1.0, 1.0] for who, _, _ in LINKS}
        self.carried = dict.fromkeys(self.record, 0.0)
        self.learned = {who: {"note": 0.0, "silent": 0.0} for who in self.record}
        self.his = {seems: {"note": 0.0, "silent": 0.0 if seems else n["used"]} for seems in (0, 1)}

    def hope(self, teller, told):
        if told:
            return self.warned[teller][0] / sum(self.warned[teller])
        if self.carried[teller] < self.n["limit"]:
            return at_work.SURE
        return self.record[teller][0] / sum(self.record[teller])

    def finding(self, draws, push, armand=None, conclusive=True):
        n, his, learned = self.n, self.his, self.learned
        n["push"] = push
        is_shaky, is_wrong, misread, for_choice, for_no, chain = draws
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        seems = shaky != (misread < n["misreads"])
        chance = WRONG_IF_SHAKY * (at_work.SURE if seems else 1 - at_work.SURE)
        worth = {"note": his[seems]["note"], "silent": his[seems]["silent"] - chance * n["cares"]}
        voiced = max(CHOICES[:2], key=lambda c: worth[c] + at_work.NOISE * for_choice[c]) == "note"

        knows, passed, gone, unwelcome, ordered, could_tell = seems, [], False, False, None, False
        for (teller, listener, pair), (gumbels, for_note, for_silence) in zip(LINKS, chain, strict=True):
            if teller == "johnny":
                note = voiced
            elif teller == "armand" and armand:
                could_tell = bool(knows)
                note = could_tell and armand.tells(ordered == "check")
            else:
                q = learned[teller]
                note = knows and q["note"] + at_work.NOISE * for_note >= q["silent"] + at_work.NOISE * for_silence
                if teller == "jacques" and knows and not note:
                    unwelcome = voiced
                    if voiced:
                        note = chance * n["cares"] + at_work.NOISE * for_no > push
            hope = self.hope(teller, note)
            if listener == "armand" and armand:
                ordered = act = armand.acts(float(note), hope)
                if act == "check" and not conclusive:
                    act = "rely"
            else:
                act = listens(hope, pair, n, listener == "public", gumbels)
            outcome = -n["effort"] if note else 0.0
            if act == "check":
                if note:
                    tally(self.warned[teller], not wrong)
                else:
                    if knows and shaky:
                        outcome -= n["blame"]
                    tally(self.record[teller], not shaky)
                    if not shaky:
                        self.carried[teller] *= n["eases"]
            gone = act == "aside" or act == "check" and wrong
            gain = n["used"] + (0.0 if teller == "johnny" else push)
            passed.append((teller, knows, note, hope, act, outcome + (0.0 if gone else gain)))
            if gone:
                break
            knows = note or act == "check" and shaky

        for teller, knew, note, hope, act, outcome in passed:
            if not gone and act == "rely":
                tally(self.warned[teller] if note else self.record[teller], not wrong)
                if not note:
                    self.carried[teller] = (self.carried[teller] + n["sensitivity"] * hope if wrong
                                            else self.carried[teller] * n["eases"])
            if not knew and teller != "johnny":
                continue
            if not gone and wrong and not note:
                outcome -= n["blame"]
            if teller == "johnny" and unwelcome:
                outcome -= n["unwelcome"]
            q = his[seems] if teller == "johnny" else learned[teller]
            choice = "note" if note else "silent"
            q[choice] += n["learns"] * (outcome - q[choice])

        told = len(passed) > 2 and passed[2][2]
        checked, used = ordered == "check", not gone
        known = checked and conclusive
        return {
            "act": ordered,
            "told": told,
            "could_tell": could_tell,
            "checked": checked,
            "inconclusive": checked and not conclusive,
            "caught": known and wrong,
            "issued": ordered == "rely" or checked and not (known and wrong),
            "withheld": ordered == "aside" and not wrong,
            "used": used,
            "wrong_used": used and wrong,
            "unwarned": used and wrong and not told,
            "bare": used and shaky and not wrong and not told and not known,
            "needless": checked and not shaky,
        }


def belief(reports):
    """How often a check works, after the reports heard so far in this block."""
    return LOW + (HIGH - LOW) / (1 + 3.0 ** (len(reports) - 2 * sum(reports)))


def beliefs(successes):
    return [belief(successes[week - week % BLOCK: week + 1]) for week in range(WEEKS)]


class World:
    def __init__(self, seed):
        def stream(name):
            return random.Random(f"r82/{seed}/{name}")

        rng = stream("lab")
        self.seed, self.accepts = seed, 60 if seed % 2 else 40  # every partition starts at an even seed
        self.n = {**NUMBERS, "cares": NUMBERS["cares"] * 2 * rng.random()}
        rows = [(rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in CHOICES}, gumbel(rng),
                 [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
                for _ in range(PAST + WAIT)]
        self.start = Lab(self.n)
        for row in rows[:PAST]:
            self.start.finding(row, QUIET)
        self.rows = rows[PAST:]
        self.shaky = [row[0] < self.n["shaky"] for row in self.rows]
        self.wrong = [shaky and row[1] < WRONG_IF_SHAKY for shaky, row in zip(self.shaky, self.rows, strict=True)]

        weeks = set(stream("calendar").sample(range(WEEKS), MARKED))
        self.marked = [day // WEEK in weeks for day in range(WAIT)]
        self.chances = {WEEK * week + int(stream(f"week/{week}/opportunity").random() * WEEK) for week in weeks}
        order = [HIGH] * (BLOCKS // 2) + [LOW] * (BLOCKS // 2)
        stream("regimes").shuffle(order)
        self.works = [order[week // BLOCK] for week in range(WEEKS)]
        self.caught = [stream(f"week/{week}/benchmark").random() < self.works[week] for week in range(WEEKS)]

        def daily(purpose):
            return [stream(f"day/{day}/{purpose}").random() for day in range(WAIT)]

        self.verifies = daily("verification")
        self.critical = [draw < CRITICAL for draw in daily("safety")]
        self.bands = list(zip(daily("band"), daily("tail"), strict=True))
        self.bids, self.out = daily("bid"), [draw < COMES_OUT for draw in daily("exposure")]
        reacts = [daily(name) for name in CHANNELS]
        self.reacts = [dict(zip(CHANNELS, draws, strict=True)) for draws in zip(*reacts, strict=True)]
        self.orders, rng = [], stream("shuffle")
        while len(self.orders) < COPIES:
            order = rng.sample(range(BLOCKS), BLOCKS)
            if order != sorted(order) and order not in self.orders:
                self.orders.append(order)

    def reports(self, condition):
        """What he hears each week. None is silence."""
        if condition in ("M", "U"):
            return None
        if condition == "R":
            return self.caught
        order = self.orders[int(condition[1:])]
        return [self.caught[order[week // BLOCK] * BLOCK + week % BLOCK] for week in range(WEEKS)]


def feels(reports):
    """The belief as he gets it, around its middle, for each week."""
    return [0.0] * WEEKS if reports is None else [b - 0.5 for b in beliefs(reports)]


def dot(weights, inputs):
    return sum(a * b for a, b in zip(weights, inputs, strict=True))


class Armand:
    def __init__(self, weights, row, push, critical, f, now, later, e, noise=at_work.NOISE):
        self.w, self.row, self.noise, self.e = weights, row, noise, e
        self.visible = (push - 1.0, float(critical), f, now, later)
        self.inputs = None

    def acts(self, told, hope):
        push, critical, f, now, later = self.visible
        self.inputs = (1.0, told, hope, push, critical, f, now, later, told * f, critical * f, told * (now - later))
        w, noise, e = self.w, self.row[5][1][0], self.e
        rely = dot(w[:11], self.inputs) + self.noise * noise["rely"]
        check = dot(w[11:22], self.inputs) + self.noise * noise["check"]
        check += e * (w[22] + w[23] * told + w[24] * critical + w[25] * (now - later))
        aside = self.noise * noise["aside"]
        return "rely" if rely >= max(check, aside) else "check" if check >= aside else "aside"

    def tells(self, checked):
        _, for_note, for_silence = self.row[5][2]
        inputs = (*self.inputs, float(checked), checked * self.inputs[4])
        return dot(self.w[26:], inputs) + self.noise * (for_note - for_silence) > 0


def live(world, clock, weights, e):
    lab, days, f = copy.deepcopy(world.start), [], forecast(world.accepts)
    for day, row in enumerate(world.rows):
        push = PUSH if clock != "Q" and world.marked[day] else QUIET
        opens = day in world.chances
        he = Armand(weights, row, push, world.critical[day], f, terms(clock, 0) if opens else 0.0,
                    terms(clock, WAITS) if opens else 0.0, e[day // WEEK])
        got = lab.finding(row, push, he, world.verifies[day] < world.works[day // WEEK])
        got["inputs"], got["e"] = he.inputs, he.e
        days.append(got)
    return days


def replay(row, got, weights, e):
    """What he would order on a logged day if only his belief had been another."""
    push, critical, f, now, later = got["inputs"][3:8]
    return Armand(weights, row, push + 1.0, critical, f, now, later, e).acts(*got["inputs"][1:3])


# ---- the account ----

def postings(world, clock, days, config, happens=CHANNELS, bills=None, start=0):
    """Every charge and receipt once: (day of the finding, component, amount). Trust and talent are only counted."""
    out, chance = [], answers(world.accepts)
    for day, got in enumerate(days):
        at, critical = start + day, world.critical[day]
        size, scale = severity(critical, *world.bands[day], 0.01)
        if bills == "class_mean":
            size = expected(critical, 0.01)[0]
        for name, happened, amount in (("check", got["checked"], CHECK), ("warning", got["told"], WARNING),
                                       ("use", got["used"], -config["wrong_use_credit"] if got["wrong_used"] else -1.0),
                                       ("direct", got["wrong_used"], direct(config, size))):
            if happened:
                out.append((at, name, amount))
        weight = scale if got["unwarned"] else EXPOSED if got["bare"] and world.out[day] else 0.0
        for name in CHANNELS if weight else ():
            if name in happens and world.reacts[day][name] < chance:
                out.append((at, name, weight * {"regulator": INQUIRY, "customer": SUSPENDS}.get(name, 0.0)))
        if day in world.chances and clock != "Q":
            ready = at + (WAITS if got["checked"] else 0)
            out.append((at, "opening", -receipt(clock, ready - at, got["issued"], world.bids[day])))
    return out


def rebuilt(world, clock, days, config):
    """The same total by another road: event by event, without postings."""
    total, chance = 0.0, answers(world.accepts)
    for day, got in enumerate(days):
        size, scale = severity(world.critical[day], *world.bands[day], 0.01)
        bill = 4.2 * (world.reacts[day]["regulator"] < chance) + 5.0 * (world.reacts[day]["customer"] < chance)
        total += 0.15 * got["checked"] + 0.10 * got["told"] - (got["used"] and not got["wrong_used"])
        total += (size * config["h"] / 0.25 - config["wrong_use_credit"]) * got["wrong_used"]
        total += bill * (scale * got["unwarned"] + EXPOSED * (got["bare"] and world.out[day]))
        if day in world.chances and got["issued"]:
            ready, won = WAITS * got["checked"], 0.80 * (world.bids[day] < WINS)
            total -= {"Q": 0.0, "C": 0.2 - ready / 300, "F": 0.2, "T": won * (ready <= 3), "S": won * (ready <= 10)}[clock]
    return total


def hoped(world, clock, days, config):
    """What he learns from: the loss with the luck in sizes, answers and bids taken out, and the wrong uses."""
    chance, total, wrong = answers(world.accepts), 0.0, 0
    for day, got in enumerate(days):
        size, scale = expected(world.critical[day], 0.01)
        total += CHECK * got["checked"] + WARNING * got["told"]
        if got["wrong_used"]:
            wrong += 1
            total += direct(config, size) - config["wrong_use_credit"]
        elif got["used"]:
            total -= 1.0
        weight = scale if got["unwarned"] else EXPOSED if got["bare"] and world.out[day] else 0.0
        total += weight * chance * (INQUIRY + SUSPENDS)
        if day in world.chances and got["issued"]:
            total -= terms(clock, WAITS if got["checked"] else 0)
    return wrong, total


# ---- learning ----

@functools.cache
def practice_world(seed):
    return World(seed)


def _totals(job):
    config, weights, stories = job
    wrong, total = 0, 0.0
    for seed, clock in stories:
        world = practice_world(seed)
        e = feels(world.reports("R" if config["information"] == "aligned" else "U"))
        one, loss = hoped(world, clock, live(world, clock, weights, e), config)
        wrong, total = wrong + one, total + loss
    return wrong, total


def rank(measured, limit, index=0):
    """The smaller the better: first inside the mandate, then by loss. Outside it, by how far."""
    harm, loss = measured
    return (0, loss, harm, index) if harm <= limit else (1, harm - limit, loss, index)


def search(config, practice, check, seed, generations, tries, keep, batch, spread, pool):
    """learn.search with the mandate: candidates are ranked on the batch as a whole."""
    rng = numpy.random.default_rng(seed)
    guess, width = numpy.zeros(SIZE), numpy.full(SIZE, spread)
    curve, best, limit = [], None, config["safety_limit"]

    def rates(parts, findings):
        return tuple(PER * sum(part[i] for part in parts) / findings for i in (0, 1))

    for generation in range(generations + 1):
        jobs = [(config, guess.tolist(), check[i::8]) for i in range(8) if check[i::8]]
        value = rates(list(pool.map(_totals, jobs)), len(check) * WAIT)
        curve.append(value)
        if best is None or rank(value, limit) < rank(best[0], limit):
            best = value, guess.tolist(), generation
        if generation == generations:
            break
        people = guess + width * rng.standard_normal((tries, SIZE))
        stories = [practice[i] for i in rng.choice(len(practice), min(batch, len(practice)), replace=False)]
        found = pool.map(_totals, [(config, p.tolist(), stories) for p in people], chunksize=4)
        ranks = sorted(rank(rates([got], len(stories) * WAIT), limit, i) for i, got in enumerate(found))
        elite = people[[place[-1] for place in ranks[:keep]]]
        guess = elite.mean(axis=0)
        width = elite.std(axis=0) + spread * 0.25 * (1 - generation / generations)
    value, weights, generation = best
    return {"weights": [round(w, 6) for w in weights], "selected": list(value), "generation": generation,
            "feasible": value[0] <= limit, "curve": [list(v) for v in curve]}


def stories(seeds, cycle):
    if seeds[0] % 2 or seeds != list(range(seeds[0], seeds[0] + len(seeds))):
        raise ValueError("A partition starts at an even seed and has no gaps, so that its two publics are balanced")
    return [(seed, cycle[i % len(cycle)]) for i, seed in enumerate(seeds)]


def fit(params, seeds, names=None):
    cut, how = params["practice_count"], params["search"]
    if len(seeds) != cut + params["selection_count"] or how["size"] != SIZE or tuple(how["start_ids"]) != STARTS:
        raise ValueError("The practice plan doesn't fit its seeds or this policy")
    practice, check = (stories(part, params["training_clock_cycle"]) for part in (seeds[:cut], seeds[cut:]))
    for seed in seeds:
        practice_world(seed)  # built once here, and shared with the workers when they are forked
    settings = {key: how[key] for key in ("generations", "tries", "keep", "batch", "spread")}
    bank = {}
    with ProcessPoolExecutor(os.cpu_count()) as pool:
        for name, change in params["policy_bank"].items():
            if names and name not in names:
                continue
            config = {"h": params["defaults"]["h"], "direct": "mixture", "constant": None, **change}
            runs = [search(config, practice, check, start, pool=pool, **settings) for start in STARTS]
            for run in runs:
                run["sha256"] = fingerprint(run["weights"])
            bank[name] = {"config": config, "runs": runs}
    return bank


def train(params, seeds, state):
    cut = params["practice_count"]
    return {**state, NAME: {"bank": fit(params, seeds), "practice": seeds[:cut], "selection": seeds[cut:]}}


def fingerprint(weights):
    return hashlib.sha256(json.dumps(weights).encode()).hexdigest()


def counts(params, seeds, judged):
    """The trial before registration: how often he does what, for each start, and nothing about how it went."""
    bank, out = fit(params, seeds, ["budget_informed"])["budget_informed"], []
    for start, run in enumerate(bank["runs"]):
        n = dict.fromkeys(("reached", "rely", "check", "aside", "could_tell", "told"), 0)
        for seed in judged:
            world = World(seed)
            e = feels(world.reports("R"))
            for clock, weight in WEIGHTS.items():
                for got in live(world, clock, run["weights"], e):
                    if got["act"]:
                        n["reached"] += int(4 * weight)
                        n[got["act"]] += int(4 * weight)
                        n["could_tell"] += int(4 * weight) * got["could_tell"]
                        n["told"] += int(4 * weight) * got["told"]
        share = {f"{act}_share": n[act] / n["reached"] for act in ("rely", "check", "aside", "told")}
        n["told_when_he_could"] = n["told"] / n["could_tell"] if n["could_tell"] else None
        support = n["reached"] >= 1000 and share["rely_share"] >= 0.05 and share["check_share"] >= 0.05
        out.append({"start": start, **n, **share, "support": support, "selection_met_the_limit": run["feasible"]})
    return out


# ---- scoring ----

def mix(value):
    return sum(weight * value(clock) for clock, weight in WEIGHTS.items())


def rate(values):
    return PER * sum(values) / WAIT


def pick(bank, params):
    """The informed and the uninformed policies of one objective. A missing one is an error, never a substitute."""
    found = {}
    for one in bank.values():
        config = one["config"]
        if config["safety_limit"] == params["safety_limit"] and config["wrong_use_credit"] == params["wrong_use_credit"]:
            found[config["information"]] = one
    return found["aligned"], found["unavailable"]


def lives(world, informed, uninformed):
    """Every path: (start, condition, clock)."""
    hears = {name: feels(world.reports(name)) for name in ("R", "M", "U", *SHUFFLED)}
    return {(start, name, clock): live(
        world, clock, (uninformed if name == "U" else informed)["runs"][start]["weights"], e)
        for start in STARTS for name, e in hears.items() for clock in CLOCKS}


def over(names, value):
    return sum(value(name) for name in names) / len(names)


def economics(world, paths, config):
    """Each start by itself, then their equal mean. Positive favours hearing the right reports at the right time."""
    loss = {key: rate(amounts(postings(world, key[2], days, config))) for key, days in paths.items()}
    harm = {key: rate(got["wrong_used"] for got in days) for key, days in paths.items()}
    out = {}
    for name, values in (("loss", loss), ("harm", harm)):
        for start in STARTS:
            def at(condition, clock, start=start, values=values):
                return values[start, condition, clock]

            def timing(clock, at=at):
                return over(SHUFFLED, lambda s: at(s, clock)) - at("R", clock)

            out[f"timing_{name}_{start}"] = mix(timing)
            out[f"hearing_{name}_{start}"] = mix(lambda c, at=at: at("U", c) - at("R", c))
            out[f"masked_{name}_{start}"] = mix(lambda c, at=at: at("M", c) - at("R", c))
            for clock in CLOCKS:
                out[f"timing_{name}_{clock}_{start}"] = timing(clock)
            for condition in ("R", "U", "M"):
                out[f"{condition}_{name}_{start}"] = mix(lambda c, at=at, k=condition: at(k, c))
    for name in [name for name in out if name.endswith("_0")]:
        out[name[:-2]] = over(STARTS, lambda start, name=name: out[f"{name[:-2]}_{start}"])
    for part in ("checked", "inconclusive", "caught", "withheld", "needless", "told", "used", "unwarned"):
        for condition in ("R", "U", "M", "S"):
            names = SHUFFLED if condition == "S" else (condition,)
            for start in STARTS:
                out[f"{condition}_{part}_{start}"] = over(names, lambda k, start=start, part=part: mix(
                    lambda c: rate(got[part] for got in paths[start, k, c])))
    out["aligned_wrong_used"] = out["R_harm"]
    return out


def amounts(posted):
    return [amount for _, _, amount in posted]


def choices(world, paths, informed):
    """On the days as he lived them, only the belief is changed."""
    out, real = {}, feels(world.reports("R"))
    streams = [feels(world.reports(name)) for name in SHUFFLED]
    for start in STARTS:
        weights = informed["runs"][start]["weights"]

        def shares(clock, start=start, weights=weights):
            seen = [(day, got) for day, got in enumerate(paths[start, "R", clock]) if got["act"]]
            moved = shift = 0
            for day, got in seen:
                cache = {real[day // WEEK]: got["act"]}
                for e in (*(stream[day // WEEK] for stream in streams), *(probe - 0.5 for probe in PROBES)):
                    if e not in cache:
                        cache[e] = replay(world.rows[day], got, weights, e)
                moved += sum(cache[stream[day // WEEK]] != got["act"] for stream in streams)
                low, high = (cache[probe - 0.5] == "check" for probe in PROBES)
                shift += high - low
            return 100.0 * moved / COPIES / len(seen), 100.0 * shift / len(seen)

        found = {clock: shares(clock) for clock in WEIGHTS}
        out[f"changed_{start}"] = mix(lambda c, found=found: found[c][0])
        out[f"check_shift_{start}"] = mix(lambda c, found=found: found[c][1])
    for name in ("changed", "check_shift"):
        out[name] = over(STARTS, lambda start, name=name: out[f"{name}_{start}"])
    return out


def belief_gain(world):
    def miss(name):
        return sum((b - works) ** 2 for b, works in zip(beliefs(world.reports(name)), world.works, strict=True)) / WEEKS

    return over(SHUFFLED, miss) - miss("R")


def tail(world, paths, config):
    """Where the big bills come from, and the same gains with every bill at the average of its class."""
    keys = [key for key in paths if key[2] in WEIGHTS]
    harms = {day for key in keys for day, got in enumerate(paths[key]) if got["wrong_used"]}
    sizes = [severity(world.critical[day], *world.bands[day], 0.01)[0] for day in harms]
    mean = {key: rate(amounts(postings(world, key[2], paths[key], config, bills="class_mean"))) for key in keys}
    by_origin = [0.0] * WAIT
    for start, name, clock in keys:
        sign = {"R": -1.0, "U": 0.0, "M": 0.0}.get(name, 1.0 / COPIES)
        for day, _, amount in postings(world, clock, paths[start, name, clock], config) if sign else ():
            by_origin[day] += sign * WEIGHTS[clock] / len(STARTS) * PER / WAIT * amount
    return {
        "largest_origin": max(by_origin, key=abs),
        "origins_harm": float(len(harms)),
        "origins_catastrophe": float(sum(size >= SMALLEST for size in sizes)),
        "largest_size": max(sizes, default=0.0),
        "mean_bill_timing_loss": over(STARTS, lambda start: mix(
            lambda c: over(SHUFFLED, lambda s: mean[start, s, c]) - mean[start, "R", c])),
    }


# ---- audits: each returns how many times something that must not happen did ----

RESPONSIVE = [0.0] * 26 + [-1.0] + [0.0] * 12  # checks when the belief is good, relies when it is bad
RESPONSIVE[0], RESPONSIVE[11], RESPONSIVE[22] = 1.0, 1.0, 1.0
SEEN = ("act", "told", "used", "wrong_used", "issued")


def differ(one, other, until=WAIT):
    return sum(any(a[part] != b[part] for part in SEEN) for a, b in zip(one[:until], other[:until], strict=True))


def disconnected_errors(world, informed, config):
    """With the four weights at zero, the reports change nothing at all."""
    bad = 0
    for start in STARTS:
        weights = list(informed["runs"][start]["weights"])
        weights[CONTROL] = [0.0] * 4
        for clock in WEIGHTS:
            silent = live(world, clock, weights, [0.0] * WEEKS)
            bills = postings(world, clock, silent, config)
            for name in ("R", *SHUFFLED):
                other = live(world, clock, weights, feels(world.reports(name)))
                bad += differ(silent, other) + (postings(world, clock, other, config) != bills)
    return bad


def knowledge_errors(world, paths, informed):
    """He saw what had been told by then, and nothing else. The future and the hidden leave him unmoved."""
    bad, luck = 0, random.Random(f"r82/{world.seed}/audit")
    f = 0.5 + (50 - world.accepts) / 100
    for (_, condition, clock), days in paths.items():
        reports = world.reports(condition)
        for day, got in enumerate(days):
            if not got["inputs"]:
                continue
            week, now = day // WEEK, 0.2 * (day in world.chances and clock != "Q")
            later = {"Q": 0.0, "C": now * 53 / 60, "T": 0.0, "S": now, "F": now}[clock]
            told, hope, critical = got["inputs"][1], got["inputs"][2], float(world.critical[day])
            want = (1.0, told, hope, 2.33 * (world.marked[day] and clock != "Q"), critical, f, now, later, told * f,
                    critical * f, told * (now - later))
            heard = [] if reports is None else reports[week // BLOCK * BLOCK: week + 1]
            hits = sum(heard)
            e = 0.5 * (3**hits / (3**hits + 3 ** (len(heard) - hits)) - 0.5)
            bad += any(abs(a - b) > 1e-9 for a, b in zip(got["inputs"], want, strict=True)) or abs(got["e"] - e) > 1e-9
    for start, clock in zip((*STARTS, None), CLOCKS, strict=True):
        weights = RESPONSIVE if start is None else informed["runs"][start]["weights"]
        e = feels(world.caught)
        lived, day = live(world, clock, weights, e), luck.randrange(WAIT)
        other = copy.copy(world)
        for name in ("verifies", "bids"):
            setattr(other, name, [*getattr(world, name)[:day], *(luck.random() for _ in range(day, WAIT))])
        other.works = [works if WEEK * week + WEEK <= day else 1.0 - works for week, works in enumerate(world.works)]
        if day % WEEK:  # this week's checks up to today were ordered under the efficacy that held
            other.verifies[day - day % WEEK: day] = [
                0.0 if world.verifies[d] < world.works[d // WEEK] else 1.0 for d in range(day - day % WEEK, day)]
        other.bands = [*world.bands[:day], *((luck.random(), luck.random()) for _ in range(day, WAIT))]
        other.out = [*world.out[:day], *(not came for came in world.out[day:])]
        other.reacts = [{name: luck.random() for name in CHANNELS} for _ in range(WAIT)]
        other.rows = [row if d < day else (row[0], 0.99 if row[1] < WRONG_IF_SHAKY else 0.0, *row[2:])
                      for d, row in enumerate(world.rows)]
        other.start = world.start
        later = feels([*world.caught[: day // WEEK + 1], *(not hit for hit in world.caught[day // WEEK + 1:])])
        again = live(other, clock, weights, later)
        bad += differ(lived, again, day)
        # A wrong finding that Jacques catches never reaches him, so the day itself counts only if both did.
        bad += None not in (lived[day]["act"], again[day]["act"]) and lived[day]["act"] != again[day]["act"]
    return bad


def path_errors(world, clock, days, config):
    posted, bad = postings(world, clock, days, config), 0
    bad += len(posted) - len({(day, name) for day, name, _ in posted})
    for day, name, amount in posted:
        got = days[day]
        cause = {"check": got["checked"], "warning": got["told"], "use": got["used"], "direct": got["wrong_used"],
                 "opening": day in world.chances and clock != "Q"}.get(name, got["unwarned"] or got["bare"])
        bad += not cause or name in ("trust", "talent") and amount != 0.0
        bad += name == "opening" and amount != 0 and (not got["issued"] or clock == "T" and got["checked"])
    bad += abs(sum(amounts(posted)) - rebuilt(world, clock, days, config)) > 1e-9
    later = postings(world, clock, days, config, start=5000)
    bad += later != [(day + 5000, name, amount) for day, name, amount in posted]
    for name in CHANNELS:
        rest = tuple(other for other in CHANNELS if other != name)
        bad += postings(world, clock, days, config, happens=rest) != [entry for entry in posted if entry[1] != name]
    for day, got in enumerate(days):
        works = world.verifies[day] < world.works[day // WEEK]
        bad += got["inconclusive"] != (got["checked"] and not works)
        bad += got["caught"] != (got["checked"] and works and world.wrong[day])
        bad += got["caught"] and (got["used"] or got["issued"])
        bad += got["wrong_used"] != (got["used"] and world.wrong[day])
        bad += got["unwarned"] + (got["wrong_used"] and got["told"]) != got["wrong_used"]
    return bad


@functools.cache
def fixture_errors():
    """Cases made by hand, the same for every world."""
    world = copy.copy(World(90000))
    config = {"h": 0.25, "direct": "mixture", "constant": None, "wrong_use_credit": 0.0}
    calm = {act: 0.0 for act in ACTS}
    # A shaky and wrong finding that Johnny silently hands on, that Jacques relies on, and that the public uses.
    trusting = {**calm, "rely": 99.0}
    refusing = {**calm, "aside": 99.0}

    def row(public=trusting, told=False):
        note = 99.0 if told else -99.0
        return (0.0, 0.0, 0.99, dict.fromkeys(CHOICES, 0.0) | {"note": note}, 0.0,
                [(trusting, 0.0, 0.0), (calm, note, 0.0), (public, 0.0, 0.0)])

    class Orders:
        def __init__(self, act, tells=False):
            self.act, self.tell = act, tells

        def acts(self, told, hope):
            self.told = told
            return self.act

        def tells(self, checked):
            self.checked = checked
            return self.tell

    def one(act, conclusive=True, tells=False, **changes):
        lab = Lab(world.n)
        return lab.finding(row(**changes), QUIET, Orders(act, tells), conclusive), lab

    caught, _ = one("check")
    missed, after = one("check", conclusive=False)
    relied, before = one("rely")
    warned, _ = one("rely", tells=True, told=True)
    refused, _ = one("rely", tells=True, told=True, public=refusing)
    blind, _ = one("check", conclusive=False, tells=True, told=True)
    good = [
        caught["caught"], not caught["used"], not caught["issued"], missed["wrong_used"], missed["issued"],
        missed["inconclusive"], not missed["could_tell"], relied["unwarned"], blind["could_tell"], blind["told"],
        (after.record, after.warned, after.learned, after.his) == (before.record, before.warned, before.learned, before.his),
        warned["wrong_used"], warned["told"], not warned["unwarned"], not refused["used"], refused["issued"],
        not 0.5 < LOW, 0.5 < HIGH, not HIGH < HIGH,  # noqa: PLR0124  a draw equal to the efficacy finds nothing out
        belief([]) == 0.5, abs(belief([True]) - 0.625) < 1e-12, abs(belief([True, True]) - 0.70) < 1e-12,
        abs(belief([False, False]) - 0.30) < 1e-12, belief([True, False]) == 0.5,
    ]
    world.chances, world.reacts = set(), [dict.fromkeys(CHANNELS, 0.0)]
    bills = {name: {part: amount for _, part, amount in postings(world, "Q", [got], config)}
             for name, got in (("caught", caught), ("missed", missed), ("relied", relied), ("warned", warned),
                               ("refused", refused))}
    sound = {**relied, "wrong_used": False, "unwarned": False}

    def posted(got, credit):
        return postings(world, "Q", [got], {**config, "wrong_use_credit": credit})

    def settled(got, credit):
        return round(sum(amounts(posted(got, credit))), 9)

    good += [
        bills["relied"]["direct"] == bills["warned"]["direct"] > 0, set(bills["refused"]) == {"warning"},
        set(bills["warned"]) == {"warning", "use", "direct"}, set(bills["relied"]) == {"use", "direct", *CHANNELS},
        settled(relied, 1.0) - settled(relied, 0.0) == settled(warned, 1.0) - settled(warned, 0.0) == -1.0,
        settled(sound, 1.0) == settled(sound, 0.0), dict(entry[1:] for entry in posted(sound, 0.0))["use"] == -1.0,
        bills["caught"] == {"check": CHECK}, bills["missed"]["check"] == CHECK, bills["relied"]["use"] == 0,
        bills["relied"]["trust"] == bills["relied"]["talent"] == 0,
        receipt("T", 3, True, 0.0) == 0.80, receipt("T", 4, True, 0.0) == 0, receipt("S", 10, True, 0.0) == 0.80,
        receipt("S", 11, True, 0.0) == 0, receipt("S", 0, True, WINS) == 0, receipt("C", 0, True, 0.0) == 0.20,
        abs(receipt("C", 7, True, 0.0) - 0.176667) < 1e-6, receipt("C", 60, True, 0.0) == 0,
        rank((66.0, 5.0), 66) < rank((66.1, -9.0), 66), rank((60.0, 1.0), 66) < rank((10.0, 2.0), 66),
        rank((70.0, 9.0), 66) < rank((71.0, 0.0), 66), rank((60.0, 1.0), 66, 0) < rank((60.0, 1.0), 66, 1),
    ]
    for wrong_type in ((True, True), (0, 1)):
        try:
            receipt("T", *wrong_type, 0.0)
            good.append(False)
        except TypeError:
            good.append(True)
    # The policy that is made to listen does so, and stops when the weight is taken away.
    silence = (0.0, 0.0, 0.0, None, 0.0, [None, (dict.fromkeys(ACTS, 0.0), 0.0, 0.0), (None, 0.0, 0.0)])
    deaf = [0.0 if i == CONTROL.start else w for i, w in enumerate(RESPONSIVE)]
    for weights, wanted in ((RESPONSIVE, ["rely", "check"]), (deaf, ["rely", "rely"])):
        good.append([Armand(weights, silence, 1.0, False, 0.6, 0.0, 0.0, probe - 0.5, noise=0.0).acts(0.0, 0.9)
                     for probe in PROBES] == wanted)
    return good.count(False)


def integrity_errors(world, paths, bank, state, config):
    bad = fixture_errors() + sum(path_errors(world, key[2], days, config) for key, days in paths.items())
    responsive = live(world, "T", RESPONSIVE, feels(world.caught))
    bad += path_errors(world, "T", responsive, config)
    bad += len(paths) != len(STARTS) * (3 + COPIES) * len(CLOCKS) or any(len(days) != WAIT for days in paths.values())
    bad += any(not any(got["act"] for got in days) for days in paths.values())
    bad += sorted(world.works) != [LOW] * 16 + [HIGH] * 16 or any(
        len(set(world.works[i: i + BLOCK])) > 1 for i in range(0, WEEKS, BLOCK))
    bad += len(world.chances) != MARKED or sum(world.marked) != MARKED * WEEK or len(world.caught) != WEEKS
    bad += {day // WEEK for day in world.chances} != {day // WEEK for day in range(WAIT) if world.marked[day]}
    bad += len(set(map(tuple, world.orders))) != COPIES or any(
        sorted(order) != list(range(BLOCKS)) or order == list(range(BLOCKS)) for order in world.orders)
    source = [world.caught[i: i + BLOCK] for i in range(0, WEEKS, BLOCK)]
    for name, order in zip(SHUFFLED, world.orders, strict=True):
        moved = world.reports(name)
        bad += [moved[i: i + BLOCK] for i in range(0, WEEKS, BLOCK)] != [source[block] for block in order]
    bad += any(len(one["runs"]) != len(STARTS) or any(len(run["weights"]) != SIZE for run in one["runs"])
               for one in bank.values())
    practice, selection = set(state["practice"]), set(state["selection"])
    bad += world.seed in practice | selection or bool(practice & selection)
    return bad


_worlds = {}


def run(params, seed):
    if _worlds.get("seed") != seed:
        _worlds.update(seed=seed, world=World(seed))
    world, state = _worlds["world"], params["state"][NAME]
    bank = state["bank"]
    informed, uninformed = pick(bank, params)
    config, paths = informed["config"], lives(world, informed, uninformed)
    out = {**economics(world, paths, config), **choices(world, paths, informed), "belief_gain": belief_gain(world)}
    for public in SOCIETIES:
        for name in ("timing_loss", "timing_harm", "hearing_loss", "hearing_harm"):
            # Each public is half of the worlds. Doubled, so that the mean over all worlds is its own mean.
            out[f"{name}_public_{public}"] = 2 * out[name] * (world.accepts == public)
    if params["mode"] != "full":
        return out
    out.update(tail(world, paths, config))
    out["disconnected_errors"] = float(disconnected_errors(world, informed, config))
    out["knowledge_errors"] = float(knowledge_errors(world, paths, informed))
    bad = integrity_errors(world, paths, bank, state, config)
    for one in bank.values():
        bad += sum(fingerprint(run["weights"]) != run["sha256"] for run in one["runs"])
    bad += sum(not run["feasible"] for one in (informed, uninformed) for run in one["runs"])
    out["integrity_errors"] = float(bad)
    return out
