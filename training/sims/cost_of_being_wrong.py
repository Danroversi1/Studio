"""What does Armand risk by being wrong about the public, once opportunities expire and harms differ in size?

GPT wrote the design and its pass marks were frozen before this file existed
(rounds/r81-the-cost-of-being-wrong/registration.md). It repairs two faults of rounds 78 and 79: a public that
accepts little and one that accepts more are now each misread in both directions, and what Armand expects of
society is switched apart from what society does.

Every world is lived in both societies (40 or 60 in 100 accept a release under uncertainty), under three reports each
(20 points too low, right, 20 points too high) and on five clocks:

- Q, an ordinary time. In the others the same 7 of 29 weeks are marked, the push is 3.33, and each has one opportunity.
- C, a consumer opening that loses its value over 60 days, and F, the same without the loss;
- T, a bid that closes in 3 days, and S, the same bid closing in 10. A check takes 7 days.

Armand is a policy of 35 weights, found on practice worlds where the report was right (train). He sees whether Jacques
warned him, how far Jacques has been right, the push, whether the finding is for a safety-critical use, what the
report makes him expect of society (f), and what the opportunity is worth now and after a check. Never the public
itself, how bad a mistake would be, or whether a bid would win. No mood works on anybody.

A mistake costs its own size (four bands, the last with a heavy tail) and what society does about it, with chance
q(P) = 0.5 + s * (0.5 - P). Trust and talent are counted and cost nothing. Losses are in model units per 1,000
findings, where one finding in ordinary use is worth 1. Every price, frequency and delay is an assumption.
Outside canon.
"""

import copy
import functools
import hashlib
import json
import random

from trainloop.restarts import search

from . import at_work
from .lab_env import Lab
from .launch_weeks import WEEK
from .responsibility import PAST, WAIT
from .the_chain import WRONG_IF_SHAKY
from .the_moment import QUIET
from .who_he_serves import World as Before

CHECK, WARNING, WORTH, INQUIRY, SUSPENDS = 0.15, 0.10, 1.0, 28.0 * 0.15, 5.0
PUSH, COMES_OUT, EXPOSED, REFERENCE = 3.33, 0.10, 0.0025, 0.25
CRITICAL, TAIL, SMALLEST, TAIL_MEAN = 0.10, 2.5, 15.0, 25.0
CHANNELS = ("regulator", "customer", "trust", "talent")
DRAWN_AS = {"regulator": "regulator", "customer": "customer", "trust": "backlash", "talent": "talent"}
CLOCKS = ("Q", "C", "T", "S", "F")
WEIGHTS = {"Q": 0.5, "C": 0.25, "T": 0.25}
SOCIETIES = {40: {"under": 20, "right": 40, "over": 60}, 60: {"under": 40, "right": 60, "over": 80}}
WAITS, DEADLINE, AWARD, WINS = 7, {"T": 3, "S": 10}, 0.80, 0.25
BLOCK, COPIES, INPUTS, SIZE = 4 * WEEK, 8, 11, 35
PER = 1000.0
NAME = "cost_of_being_wrong"


def answers(accepts, s=1.0):
    """The chance that society answers a mistake. "accepts" is in whole percentage points."""
    return 0.5 + s * (50 - accepts) / 100


def forecast(report, s=1.0, expects=CHANNELS):
    """What Armand expects society to do, from what he was told. Trust and talent have no part in it."""
    return answers(report, s) * (INQUIRY * ("regulator" in expects) + SUSPENDS * ("customer" in expects)) / (
        INQUIRY + SUSPENDS)


def receipt(clock, days, issued, draw):
    """What the one opportunity brings when the release is ready after so many days."""
    if type(days) is not int or type(issued) is not bool:
        raise TypeError("days is a whole number and issued is true or false")
    if not issued or clock == "Q":
        return 0.0
    if clock in DEADLINE:
        return AWARD if days <= DEADLINE[clock] and draw < WINS else 0.0
    return 0.20 * max(0.0, 1.0 - days / 60.0) if clock == "C" else 0.20


def terms(clock, days):
    """The posted value: what it brings on average, before anyone knows who wins."""
    if clock in DEADLINE:
        return AWARD * WINS if days <= DEADLINE[clock] else 0.0
    return receipt(clock, days, True, 0.0)


def severity(critical, band, tail, share):
    """The size of a mistake (Z) and how much of society's answer it can set off (m)."""
    p = share if critical else 0.0
    if band < 0.901 - p:
        return 0.10, 0.01
    if band < 0.991 - p:
        return 1.0, 0.10
    if band < 1.0 - p:
        return 5.0, 1.0
    return SMALLEST * (1.0 - tail) ** (-1.0 / TAIL), 1.0


def expected(critical, share):
    p = share if critical else 0.0
    return (0.901 - p) * 0.10 + 0.09 + 0.009 * 5.0 + p * TAIL_MEAN, (0.901 - p) * 0.01 + 0.009 + 0.009 + p


def direct(config, size):
    return (config["constant"] if config["direct"] == "constant" else size) * config["h"] / REFERENCE


class World:
    """Round 79's world without its moods and its public, the first PAST findings, and this round's own draws."""

    def __init__(self, seed):
        before = Before(seed)
        self.seed, self.n, self.moods = seed, before.n, before.attitude
        self.start = Lab(self.n)
        for row in before.rows[:PAST]:
            self.start.finding(row, QUIET)
        self.rows, self.marked = before.rows[PAST:], before.launches[PAST:]
        self.out = [draw < COMES_OUT for draw in before.out[PAST:]]
        self.reacts = [{name: draws[DRAWN_AS[name]] for name in CHANNELS} for draws in before.reacts[PAST:]]

        def draw(day, purpose):
            return random.Random(f"r81/{seed}/{day}/{purpose}").random()

        self.critical = [draw(day, "safety") < CRITICAL for day in range(WAIT)]
        self.bands = [(draw(day, "band"), draw(day, "tail")) for day in range(WAIT)]
        self.bids = [draw(day, "bid") for day in range(WAIT)]
        self.chances = set()
        for first in range(0, WAIT, WEEK):
            days = min(WEEK, WAIT - first)
            if self.marked[first]:
                self.chances.add(first + int(draw(first, "opportunity") * days))
        self.shaky = [row[0] < self.n["shaky"] for row in self.rows]
        self.wrong = [shaky and row[1] < WRONG_IF_SHAKY for shaky, row in zip(self.shaky, self.rows, strict=True)]


class Armand:
    """One day of him. The lab asks him what to do, and then whether to warn the public."""

    def __init__(self, weights, row, push, critical, f, now, later):
        self.w, self.row = weights, row
        self.visible = (push - 1.0, float(critical), f, now, later)
        self.inputs = self.act = None

    def acts(self, sees):
        push, critical, f, now, later = self.visible
        told = sees["told"]
        self.inputs = (1.0, told, sees["hope"], push, critical, f, now, later, told * f, critical * f,
                       told * (now - later))
        noise, w = self.row[5][1][0], self.w
        rely = sum(a * b for a, b in zip(w, self.inputs)) + at_work.NOISE * noise["rely"]
        check = sum(a * b for a, b in zip(w[INPUTS:], self.inputs)) + at_work.NOISE * noise["check"]
        aside = at_work.NOISE * noise["aside"]
        self.act = "rely" if rely >= max(check, aside) else "check" if check >= aside else "aside"
        return self.act

    def tells(self, sees):
        _, for_note, for_silence = self.row[5][2]
        inputs = (*self.inputs, sees["checked"], sees["checked"] * self.inputs[4])
        return sum(a * b for a, b in zip(self.w[2 * INPUTS:], inputs)) + at_work.NOISE * (for_note - for_silence) > 0


def live(world, clock, reports, weights, f):
    """The scored days of one path. "reports" is what the contact says each week, "f" what that makes him expect."""
    lab, days = copy.deepcopy(world.start), []
    for day, row in enumerate(world.rows):
        busy, chance = clock != "Q" and world.marked[day], day in world.chances
        push = PUSH if busy else QUIET
        he = Armand(weights, row, push, world.critical[day], f(reports[day // WEEK]),
                    terms(clock, 0) if chance else 0.0, terms(clock, WAITS) if chance else 0.0)
        got = lab.finding(row, push, he)
        wrong, checked = world.wrong[day], he.act == "check"
        days.append({
            "act": he.act,
            "told": got["told"],
            "used": got["used"],
            "checked": checked,
            "issued": he.act == "rely" or checked and not wrong,
            "harm": got["used"] and wrong and not got["told"],
            "wrong_used": got["used"] and wrong,
            "bare": got["used"] and world.shaky[day] and not wrong and not got["told"] and not checked,
            "needless": checked and not world.shaky[day],
            "inputs": he.inputs,
        })
    return days


def postings(world, clock, society, days, config, happens=CHANNELS, bills=None, start=0):
    """Every charge and receipt once: (day of the finding, component, amount). Trust and talent are only counted."""
    out, chance = [], answers(society, config["s"])
    for day, got in enumerate(days):
        at = start + day
        critical = world.critical[day]
        size, scale = severity(critical, *world.bands[day], config["critical_tail"])
        if bills == "class_mean":
            size = expected(critical, config["critical_tail"])[0]
        for name, happened, amount in (("check", got["checked"], CHECK), ("warning", got["told"], WARNING),
                                       ("use", got["used"], -WORTH)):
            if happened:
                out.append((at, name, amount))
        if got["harm"] or config["include_warned"] and got["wrong_used"]:
            out.append((at, "direct", direct(config, size)))
        weight = scale if got["harm"] else EXPOSED if got["bare"] and world.out[day] else 0.0
        for name in CHANNELS if weight else ():
            if name in happens and world.reacts[day][name] < chance:
                out.append((at, name, weight * {"regulator": INQUIRY, "customer": SUSPENDS}.get(name, 0.0)))
        if day in world.chances and clock != "Q":
            ready = at + (WAITS if got["checked"] else 0)
            out.append((at, "opening", -receipt(clock, ready - at, got["issued"], world.bids[day])))
    return out


def by_day(posted, start=0):
    losses = [0.0] * WAIT
    for day, _, amount in posted:
        losses[day - start] += amount
    return losses


def rebuilt(world, clock, society, days, config):
    """The same total by another road: event by event, without postings."""
    total, chance = 0.0, answers(society, config["s"])
    for day, got in enumerate(days):
        size, scale = severity(world.critical[day], *world.bands[day], config["critical_tail"])
        reacts = [world.reacts[day][name] < chance for name in ("regulator", "customer")]
        bill = INQUIRY * reacts[0] + SUSPENDS * reacts[1]
        total += CHECK * got["checked"] + WARNING * got["told"] - got["used"]
        total += direct(config, size) * (got["wrong_used"] if config["include_warned"] else got["harm"])
        total += bill * (scale * got["harm"] + EXPOSED * (got["bare"] and world.out[day]))
        if day in world.chances and got["issued"]:
            ready = WAITS * got["checked"]
            won = 0.80 * (world.bids[day] < 0.25)
            total -= {"Q": 0.0, "C": 0.2 - ready / 300, "F": 0.2, "T": won * (ready <= 3), "S": won * (ready <= 10)}[clock]
    return total


# ---- learning ----

@functools.cache
def practice_world(seed):
    return World(seed)


class Practice:
    """What a policy brings per finding on a world where the report is right. Luck in size, answers and bids is out."""

    def __init__(self, config):
        self.config = config
        self.means = {critical: expected(critical, config["critical_tail"]) for critical in (False, True)}

    def __call__(self, weights, story):
        seed, clock, society = story
        world, config = practice_world(seed), self.config
        chance, total = answers(society, config["s"]), 0.0
        f = forecast(society, config["s"])
        for day, got in enumerate(live(world, clock, [society] * WAIT, weights, lambda report: f)):
            size, scale = self.means[world.critical[day]]
            total += CHECK * got["checked"] + WARNING * got["told"] - WORTH * got["used"]
            if got["harm"] or config["include_warned"] and got["wrong_used"]:
                total += direct(config, size)
            weight = scale if got["harm"] else EXPOSED if got["bare"] and world.out[day] else 0.0
            total += weight * chance * (INQUIRY + SUSPENDS)
            if day in world.chances and got["issued"]:
                total -= terms(clock, WAITS if got["checked"] else 0)
        return -total / WAIT


def stories(seeds, params):
    """Every clock in every society, equally often."""
    clocks, truthful = params["clocks"], [round(100 * p) for p in params["truthful"]]
    return [(seed, clocks[i // len(truthful) % len(clocks)], truthful[i % len(truthful)])
            for i, seed in enumerate(seeds)]


def train(params, seeds, state):
    cut, how = params["practice_count"], params["search"]
    if len(seeds) != cut + params["selection_count"] or how["size"] != SIZE:
        raise ValueError("The practice plan doesn't fit its seeds or this policy")
    practice, selection = stories(seeds[:cut], params), stories(seeds[cut:], params)
    for seed in seeds:
        practice_world(seed)  # built once here, and shared with the workers when they are forked
    settings = {key: how[key] for key in ("starts", "generations", "tries", "keep", "batch", "spread")}
    learned = {}
    for name, change in params["policy_bank"].items():
        config = {"constant": None, **params["defaults"], **change}
        weights, runs = search(Practice(config), SIZE, practice, selection, **settings)
        learned[name] = {"config": config, "weights": weights, "runs": runs, "sha256": fingerprint(weights)}
    return {**state, NAME: {"fits": learned, "practice": seeds[:cut], "selection": seeds[cut:]}}


def fingerprint(weights):
    return hashlib.sha256(json.dumps(weights).encode()).hexdigest()


# ---- scoring ----

def steady(report):
    return [report] * -(-WAIT // WEEK)


def changed(one, other):
    pairs = [(a["act"], a["told"], b["act"], b["told"]) for a, b in zip(one, other, strict=True) if a["act"] and b["act"]]
    return len(pairs), sum(p[:2] != p[2:] for p in pairs)


def mix(value):
    """Both societies equally, the ordinary clock for half and C and T for a quarter each."""
    return sum(weight * value(society, clock) for society in SOCIETIES for clock, weight in WEIGHTS.items()) / 2


def rate(values, days=None):
    values = values if days is None else [values[day] for day in days]
    return PER * sum(values) / len(values)


def lives(world, fit, expects=CHANNELS, f=None, clocks=CLOCKS):
    """All paths of one policy: society, reading and clock. Each is lived for itself, also when two must agree."""
    f = f or (lambda report: forecast(report, fit["config"]["s"], expects))
    return {(society, reading, clock): live(world, clock, steady(report), fit["weights"], f)
            for society, readings in SOCIETIES.items() for reading, report in readings.items() for clock in clocks}


def losses(world, paths, config, **switches):
    return {key: by_day(postings(world, key[2], key[0], days, config, **switches)) for key, days in paths.items()}


def economics(world, paths, lost):
    marked = [day for day in range(WAIT) if world.marked[day]]
    chances = sorted(world.chances)

    def error(values, society, clock, reading, days=None):
        return rate(values[society, reading, clock], days) - rate(values[society, "right", clock], days)

    def both(values, society, clock, days=None):
        return (error(values, society, clock, "over", days) + error(values, society, clock, "under", days)) / 2

    def part(name):
        return {key: [float(got[name]) for got in days] for key, days in paths.items()}

    def share(society, clock, reading):
        met, other = changed(paths[society, reading, clock], paths[society, "right", clock])
        return 100.0 * other / met if met else 0.0

    parts = {"loss": lost, **{name: part(name) for name in ("harm", "wrong_used", "needless", "checked", "told", "used")}}
    out = {"changed": mix(lambda p, c: (share(p, c, "over") + share(p, c, "under")) / 2),
           "cost_loss": mix(lambda p, c: both(lost, p, c)),
           "amplified": sum((both(lost, p, "C", marked) + both(lost, p, "T", marked)) / 2 - both(lost, p, "Q", marked)
                            for p in SOCIETIES) / 2}
    for name, values in parts.items():
        out[f"right_{name}"] = mix(lambda p, c, values=values: rate(values[p, "right", c]))
        for reading in ("over", "under"):
            out[f"{reading}_{name}"] = mix(lambda p, c, values=values, reading=reading: error(values, p, c, reading))
            if name in ("loss", "harm", "needless", "told"):
                for society in SOCIETIES:
                    out[f"{reading}_{name}_{society}"] = sum(
                        weight * error(values, society, clock, reading) for clock, weight in WEIGHTS.items())
    for name, one, other in (("deadline", "T", "S"), ("decay", "C", "F")):
        for days, suffix in ((chances, "_chances"), (None, "_all")):
            out[name + suffix] = sum(both(lost, p, one, days) - both(lost, p, other, days) for p in SOCIETIES) / 2
    for clock in CLOCKS:
        out[f"chance_checked_{clock}"] = sum(rate(parts["checked"][p, "right", clock], chances) for p in SOCIETIES) / 2
    return out


def shuffles(world, fit):
    """Eight copies in which the right and the wrong report trade places in some blocks of four weeks."""
    config, weeks, known = fit["config"], -(-WAIT // WEEK), {}

    def path(clock, stream):
        if (clock, stream) not in known:
            known[clock, stream] = live(world, clock, stream, fit["weights"],
                                        lambda report: forecast(report, config["s"]))
        return known[clock, stream]

    out = {}
    for i in range(COPIES):
        swap = [random.Random(f"r81/{world.seed}/shuffle/{i}/{block}").random() < 0.5 for block in range(-(-WAIT // BLOCK))]
        swap = [swap[week * WEEK // BLOCK] for week in range(weeks)]

        def gap(society, clock, swap=swap):
            total, right = 0.0, SOCIETIES[society]["right"]
            for reading in ("over", "under"):
                wrong = SOCIETIES[society][reading]
                one = tuple(right if s else wrong for s in swap)
                other = tuple(wrong if s else right for s in swap)
                total += sum(sign * rate(by_day(postings(world, clock, society, path(clock, stream), config)))
                             for sign, stream in ((1, one), (-1, other)))
            return total / 2

        out[f"shuffled_{i}"] = mix(gap)
    return out


def replay(row, inputs, weights, f):
    """What he would do on a logged day with other weights or another forecast, and all else as it was."""
    push, critical, now, later = inputs[3], inputs[4], inputs[6], inputs[7]
    he = Armand(weights, row, push + 1.0, critical, f, now, later)
    return he.acts({"told": inputs[1], "hope": inputs[2]})


def diagnostics(world, paths, fits, primary):
    """Section 9 of the registration: what is published whatever the verdict, and never judged."""
    fit, out = fits[primary], {}
    config, chances = fit["config"], sorted(world.chances)

    def gap(lost, society, clock):
        right = rate(lost[society, "right", clock])
        return (rate(lost[society, "over", clock]) + rate(lost[society, "under", clock])) / 2 - right

    def cost(lost):
        return mix(lambda society, clock: gap(lost, society, clock))

    for name in CHANNELS:
        rest = tuple(other for other in CHANNELS if other != name)
        fewer = lives(world, fit, expects=rest, clocks=WEIGHTS)
        same_paths = {key: days for key, days in paths.items() if key[2] in WEIGHTS}
        out[f"cut_{name}_expects"] = cost(losses(world, fewer, config))
        out[f"cut_{name}_happens"] = cost(losses(world, same_paths, config, happens=rest))
        out[f"cut_{name}_both"] = cost(losses(world, fewer, config, happens=rest))
        out[f"count_{name}"] = mix(lambda p, c, name=name: PER / WAIT * sum(
            entry[1] == name for entry in postings(world, c, p, paths[p, "right", c], config)))

    bills = losses(world, paths, config, bills="class_mean")
    out["mean_bill_cost_loss"] = cost(bills)
    for name, other in fits.items():
        if name.startswith("mix_"):
            lost = losses(world, paths, {**config, "h": other["config"]["h"]})
            out[f"fixed_{name}_cost_loss"] = cost(lost)
            out[f"fixed_{name}_right_loss"] = mix(lambda p, c, lost=lost: rate(lost[p, "right", c]))

    def share(pairs):
        return 100.0 * sum(a != b for a, b in pairs) / len(pairs)

    def logged(society, clock):
        return [(world.rows[day], got) for day, got in enumerate(paths[society, "right", clock]) if got["inputs"]]

    out["immediate_changed"] = mix(lambda p, c: sum(
        share([(got["act"], replay(row, got["inputs"], fit["weights"], forecast(SOCIETIES[p][reading], config["s"])))
               for row, got in logged(p, c)]) for reading in ("over", "under")) / 2)
    for name, other in fits.items():
        if name != primary:
            out[f"refit_{name}_changed"] = mix(lambda p, c, other=other: share(
                [(got["act"], replay(row, got["inputs"], other["weights"], got["inputs"][5])) for row, got in logged(p, c)]))

    def on_chances(clock, count):
        return sum(PER / len(chances) * (
            sum(count(paths[p, "over", clock][day], clock, day) + count(paths[p, "under", clock][day], clock, day)
                for day in chances) / 2 - sum(count(paths[p, "right", clock][day], clock, day) for day in chances))
            for p in SOCIETIES) / 2

    counts = {name: lambda got, clock, day, name=name: got[name] for name in ("checked", "told", "used", "harm")}
    counts["unqualified"] = lambda got, clock, day: terms(clock, WAITS if got["checked"] else 0) * got["issued"] == 0
    counts["forfeited"] = lambda got, clock, day: world.bids[day] < WINS and counts["unqualified"](got, clock, day)
    for part, count in counts.items():
        out[f"deadline_{part}_chances"] = on_chances("T", count) - on_chances("S", count)
        if part != "forfeited":
            out[f"decay_{part}_chances"] = on_chances("C", count) - on_chances("F", count)

    harms = {day for (_, _, clock), days in paths.items() if clock in WEIGHTS
             for day, got in enumerate(days) if got["harm"]}
    out["origins_harm"] = float(len(harms))
    out["origins_catastrophe"] = float(sum(
        severity(world.critical[day], *world.bands[day], config["critical_tail"])[0] >= SMALLEST for day in harms))
    lost = losses(world, paths, config)
    by_origin = [mix(lambda p, c, day=day: PER / WAIT * (
        (lost[p, "over", c][day] + lost[p, "under", c][day]) / 2 - lost[p, "right", c][day])) for day in range(WAIT)]
    out["largest_origin"] = max(by_origin, key=abs)
    out["harms_critical"] = mix(lambda p, c: PER / WAIT * sum(
        got["harm"] and world.critical[day] for day, got in enumerate(paths[p, "right", c])))
    return {name: float(value) for name, value in out.items()}


# ---- audits: each returns how many times something that must not happen did ----

def same(one, other, parts=("act", "told", "used", "harm")):
    return sum(any(a[part] != b[part] for part in parts) for a, b in zip(one, other, strict=True))


def hidden_changes(world, paths, lost, config):
    """Two societies that he reads the same. Only what they do afterwards may differ."""
    bad = 0
    for low, high in (("right", "under"), ("over", "right")):
        for clock in CLOCKS:
            one, other = paths[40, low, clock], paths[60, high, clock]
            bad += same(one, other)
            bills = [[amount for _, name, amount in postings(world, clock, society, days, config) if name == "direct"]
                     for society, days in ((40, one), (60, other))]
            bad += bills[0] != bills[1]
    return bad


def deaf_changes(world, fits):
    """Without the contact, or where society doesn't answer to its mood (s = 0), the three readings are one."""
    bad, primary, still = 0, fits["mix_0025"], fits["s_zero"]
    for fit, f in ((primary, lambda report: forecast(50)), (still, None)):
        paths = lives(world, fit, f=f)
        lost = losses(world, paths, fit["config"])
        for society in SOCIETIES:
            for clock in CLOCKS:
                for reading in ("over", "under"):
                    bad += same(paths[society, reading, clock], paths[society, "right", clock])
                    bad += lost[society, reading, clock] != lost[society, "right", clock]
    return bad


def leaks(world, paths, fit):
    """He saw only what had been posted or told by then. New luck, new moods and another public leave him unmoved."""
    bad = 0
    for (society, reading, clock), days in paths.items():
        report = SOCIETIES[society][reading]
        for day, got in enumerate(days):
            if not got["inputs"]:
                continue
            busy, chance = clock != "Q" and world.marked[day], day in world.chances
            now = {"Q": 0.0, "C": 0.2, "T": 0.2, "S": 0.2, "F": 0.2}[clock] * chance
            later = {"Q": 0.0, "C": 0.2 * 53 / 60, "T": 0.0, "S": 0.2, "F": 0.2}[clock] * chance
            told, f = got["inputs"][1], (0.5 + fit["config"]["s"] * (50 - report) / 100)
            want = (1.0, told, got["inputs"][2], 2.33 * busy, float(world.critical[day]), f, now, later, told * f,
                    world.critical[day] * f, told * (now - later))
            bad += any(abs(a - b) > 1e-9 for a, b in zip(got["inputs"], want, strict=True)) or told not in (0.0, 1.0)
    other = copy.copy(world)
    luck = random.Random(f"r81/{world.seed}/audit")
    other.moods = [-3.0 * mood + 1.0 for mood in world.moods]
    other.bands = [(luck.random(), luck.random()) for _ in range(WAIT)]
    other.bids = [luck.random() for _ in range(WAIT)]
    other.out = [luck.random() < 0.5 for _ in range(WAIT)]
    other.reacts = [{name: luck.random() for name in CHANNELS} for _ in range(WAIT)]
    for (society, reading), clock in zip(((40, "right"), (40, "over"), (60, "right"), (60, "under"), (40, "over")), CLOCKS,
                                         strict=True):
        again = live(other, clock, steady(SOCIETIES[society][reading]), fit["weights"],
                     lambda report: forecast(report, fit["config"]["s"]))
        bad += same(paths[society, reading, clock], again)
    moody = copy.copy(world)
    moody.moods = other.moods
    key = (40, "over", "T")
    again = live(moody, "T", steady(60), fit["weights"], lambda report: forecast(report, fit["config"]["s"]))
    return bad + (postings(moody, "T", 40, again, fit["config"]) != postings(world, "T", 40, paths[key], fit["config"]))


def account_errors(world, paths, config):
    bad = 0
    for (society, _, clock), days in paths.items():
        posted = postings(world, clock, society, days, config)
        bad += len(posted) - len({(day, name) for day, name, _ in posted})
        for day, name, amount in posted:
            got = days[day]
            incident = got["harm"] or got["bare"] and world.out[day]
            cause = {"check": got["checked"], "warning": got["told"], "use": got["used"],
                     "direct": got["harm"] or config["include_warned"] and got["wrong_used"],
                     "opening": day in world.chances and clock != "Q"}.get(name, incident)
            bad += not cause or name in ("trust", "talent") and amount != 0.0
        bad += abs(sum(amount for _, _, amount in posted) - rebuilt(world, clock, society, days, config)) > 1e-9
    return bad


def channel_errors(world, paths, fit):
    """Taking a channel out of what he expects, out of what happens, or out of both, touches only that road."""
    bad, config = 0, fit["config"]
    whole = {report: forecast(report, config["s"]) for report in (20, 40, 60, 80)}
    for name in CHANNELS:
        rest = tuple(other for other in CHANNELS if other != name)
        size = {"regulator": INQUIRY, "customer": SUSPENDS}.get(name, 0.0) / (INQUIRY + SUSPENDS)
        bad += sum(abs(whole[r] - forecast(r, config["s"], rest) - answers(r, config["s"]) * size) > 1e-12 for r in whole)
        fewer = lives(world, fit, expects=rest)
        if not size:
            bad += sum(same(paths[key], fewer[key]) for key in paths)
        for told_of in (paths, fewer):
            for (society, _, clock), days in told_of.items():
                full = postings(world, clock, society, days, config)
                cut = postings(world, clock, society, days, config, happens=rest)
                bad += cut != [entry for entry in full if entry[1] != name]
    # An incident that sets off everything, so that the test above can't pass because nothing happened.
    loud = copy.copy(world)
    loud.reacts = [dict.fromkeys(CHANNELS, 0.0)] * WAIT
    event = [{"act": "rely", "told": False, "used": True, "checked": False, "issued": True, "harm": True,
              "wrong_used": True, "bare": False, "needless": False, "inputs": None}]
    names = {entry[1] for entry in postings(loud, "Q", 40, event, config)}
    return bad + (names != {"use", "direct", *CHANNELS})


def time_errors(world, paths, config):
    on_time = [
        receipt("T", 3, True, 0.0) == 0.80, receipt("T", 4, True, 0.0) == 0.0,
        receipt("S", 10, True, 0.0) == 0.80, receipt("S", 11, True, 0.0) == 0.0,
        receipt("T", 0, True, 0.25) == 0.0, receipt("S", 0, True, 0.2499) == 0.80,
        receipt("C", 60, True, 0.0) == 0.0, receipt("C", 90, True, 0.0) == 0.0,
        abs(receipt("C", 7, True, 0.0) - 0.176667) < 1e-6, receipt("F", 59, True, 0.9) == 0.20,
        all(receipt(clock, 0, False, 0.0) == 0.0 for clock in CLOCKS), receipt("Q", 0, True, 0.0) == 0.0,
    ]
    for days, issued in ((True, True), (0, 1), (3.0, True)):
        try:
            receipt("T", days, issued, 0.0)
            on_time.append(False)
        except TypeError:
            on_time.append(True)
    weeks = [day // WEEK for day in world.chances]
    marked = {day // WEEK for day in range(WAIT) if world.marked[day]}
    on_time += [len(weeks) == len(marked) == 7, set(weeks) == marked]
    bad = on_time.count(False)
    for (society, _, clock), days in paths.items():
        posted = postings(world, clock, society, days, config)
        later = postings(world, clock, society, days, config, start=5000)
        bad += [(day + 5000, name, amount) for day, name, amount in posted] != later
        opened = [(day, amount) for day, name, amount in posted if name == "opening"]
        bad += [day for day, _ in opened] != (sorted(world.chances) if clock != "Q" else [])
        for day, amount in opened:
            got = days[day]
            caught = got["checked"] and world.wrong[day] or got["act"] in (None, "aside")
            bad += bool(caught and amount) or clock == "T" and got["checked"] and amount != 0
    return bad


def design_errors(world, paths, state, before):
    fits, bad = state["fits"], 0
    bad += len(fits) != 14 or any(len(fit["weights"]) != SIZE for fit in fits.values())
    bad += any(fingerprint(fit["weights"]) != fit["sha256"] or before[name] != fit["sha256"] for name, fit in fits.items())
    bad += world.seed in state["practice"] or world.seed in state["selection"]
    bad += bool(set(state["practice"]) & set(state["selection"]))
    bad += len(paths) != 30 or any(len(days) != WAIT for days in paths.values())
    bad += sum(not changed(days, paths[society, "right", clock])[0] for (society, _, clock), days in paths.items())
    for critical, draws in zip(world.critical, world.bands, strict=True):
        size, scale = severity(critical, *draws, 0.01)
        bad += not (size in (0.10, 1.0, 5.0) or critical and size >= SMALLEST) or scale not in (0.01, 0.10, 1.0)
    return bad


_world = {}


def run(params, seed):
    if _world.get("seed") != seed:
        _world.update(seed=seed, world=World(seed))
    world, state, mode = _world["world"], params["state"][NAME], params["mode"]
    fits = state["fits"]
    if mode == "price_only":
        name = next(name for name, fit in fits.items() if name.startswith("mix_") and fit["config"]["h"] == params["h"])
    else:
        name = params["fit"] if mode == "fit_only" else params["primary_fit"]
    fit, before = fits[name], {name: fingerprint(fit["weights"]) for name, fit in fits.items()}
    paths = lives(world, fit)
    lost = losses(world, paths, fit["config"])
    out = economics(world, paths, lost)
    if mode != "full":
        return out
    out.update(shuffles(world, fit))
    out.update(diagnostics(world, paths, fits, name))
    for (society, reading, clock), days in lost.items():
        out[f"loss_{society}_{reading}_{clock}"] = rate(days)
    out["hidden_changes"] = float(hidden_changes(world, paths, lost, fit["config"]))
    out["deaf_changes"] = float(deaf_changes(world, fits))
    out["leaks"] = float(leaks(world, paths, fit))
    out["account_errors"] = float(account_errors(world, paths, fit["config"]))
    out["channel_errors"] = float(channel_errors(world, paths, fit))
    out["time_errors"] = float(time_errors(world, paths, fit["config"]))
    out["design_errors"] = float(design_errors(world, paths, state, before))
    return out
