"""Who does Armand think he is serving? What it costs him to be wrong about society.

Round 75 found that it didn't matter whether Armand was right about the public's mood, in a lab where nothing the
public felt could reach him. Here it can. GPT wrote the design and its pass marks were frozen before this file existed
(rounds/r78-who-he-serves/registration.md). Four stories are lived by every world, on the same draws:

- A, an ordinary time, and he is right about society; B, the same time, and he is wrong about it;
- C and D, the same two, with a rival launching in one week out of four.

In half of the worlds 40 in 100 people accept a release under uncertainty, in the other half 60. When he is wrong he
is told the other number. A contact tells him, at the start of each week. The first PAST findings are the same in all
four stories: no launches, and a contact who says 50.

What he does with it: society answers a mistake with chance q(P) = 0.5 + s * (0.5 - P), so he counts the cost of a
mistake q(what he was told) / q(0.5) times. That is all his belief does. It weighs on him as a listener (rely, check
or set aside) and when he decides whether to tell the public.

What society then does goes by what people really accept. "uptake": the public relies on what it reads a little more
or less, as in round 75. And an incident sets off four answers, each with chance q(P) on a draw that all stories share:

- backlash, in points of trust (12, as Boeing lost), and talent, in extra turnover (3.93%, Briscoe and DesJardine).
  Neither is turned into money;
- a regulator's inquiry, in extra checks at 0.15 each, and customers who suspend, in findings' worth of use.

An unwarned harm is always an incident. A shaky release that Armand didn't check and nobody was warned of, and that
did no harm, is a smaller one if it comes out. Otherwise it stays private and costs nothing. Only the difference from
the same incident in a neutral society (P = 0.5) is charged, because round 77's account already holds the rest.

The sizes OURS, how he uses what he is told and how the public takes it up are Claude's, made without a try, because
the design left them open. "Loss" is in percent of the company's value. Outside canon.
"""

import math
import random

from . import at_work
from .ceo_mind import CRASH, PROMISE, RIVAL, value
from .launch_weeks import WEEK, calendar
from .real_deadlines import PUSHES
from .responsibility import CHOICES, PAST, WAIT, tally
from .the_chain import ACTS, LINKS, WRONG_IF_SHAKY, gumbel
from .the_middle import NUMBERS, listens
from .the_moment import EVERY, FEEL, LASTS, QUIET, mood

CHECK = 0.15
CHANNELS = ("backlash", "regulator", "customer", "talent")
OURS = {
    "comes_out": 0.10,  # how often an unchecked release that did no harm becomes public
    "smaller": 0.25,  # the size of that incident, next to a harm
    "inquiry": 28.0,  # extra checks in an inquiry
    "suspends": 5.0,  # what customers who suspend take, in findings' worth of use
}
TRUST, TURNOVER = 12.0, 3.93
BLOCK, SHUFFLES = 4 * WEEK, 8


def train(params, seeds, state):
    """Each chain learns only from its own past."""
    return state


def answers(accepts, s):
    return 0.5 + s * (0.5 - accepts)


class Lab:
    """mood_lab.Lab, with one more number: how many times Armand counts the cost of a mistake."""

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

    def finding(self, draws, push, moods, counts=1.0):
        n, his, learned = self.n, self.his, self.learned
        lifts = {who: math.exp(FEEL * mood) for who, mood in moods.items()}
        presses = {who: push * lifts.get(who, 1.0) for who in ("jacques", "armand")}
        is_shaky, is_wrong, misread, for_choice, for_no, chain = draws
        shaky = is_shaky < n["shaky"]
        wrong = shaky and is_wrong < WRONG_IF_SHAKY
        seems = shaky != (misread < n["misreads"])
        chance = WRONG_IF_SHAKY * (at_work.SURE if seems else 1 - at_work.SURE)
        worth = {"note": his[seems]["note"], "silent": his[seems]["silent"] - chance * n["cares"]}
        voiced = max(CHOICES[:2], key=lambda c: worth[c] + at_work.NOISE * for_choice[c]) == "note"

        knows, passed, gone, unwelcome = seems, [], False, False
        for (teller, listener, pair), (gumbels, for_note, for_silence) in zip(LINKS, chain, strict=True):
            if teller == "johnny":
                note = voiced
            else:
                q = learned[teller]
                fears = WRONG_IF_SHAKY * n["blame"] * (counts - 1) if teller == "armand" else 0.0
                note = knows and (q["note"] + at_work.NOISE * for_note
                                  >= q["silent"] - fears + at_work.NOISE * for_silence)
                if teller == "jacques" and knows and not note:
                    unwelcome = voiced
                    if voiced:
                        note = chance * n["cares"] + at_work.NOISE * for_no > presses["jacques"]
            hope = self.hope(teller, note)
            mistake = n["wrong_times"] / lifts.get(listener, 1.0) * (counts if listener == "armand" else 1.0)
            act = listens(hope, pair, {**n, "push": presses.get(listener, push), "wrong_times": mistake},
                          listener == "public", gumbels)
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
            gain = n["used"] + (0.0 if teller == "johnny" else presses[teller])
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

        reached, ahead = len(passed) > 1, len(passed) > 2
        checked = reached and passed[1][4] == "check"
        unwarned = not gone and not passed[-1][2]
        return {
            "used": not gone,
            "harm": unwarned and wrong,
            "bare": unwarned and shaky and not wrong and not checked,
            "checked": checked,
            "needless": checked and not shaky,
            "told": ahead and passed[2][2],
            "armand": (passed[1][4], ahead and passed[2][2]) if reached else None,
            "public": passed[2][4] if ahead else None,
        }


class World:
    def __init__(self, seed):
        rng = random.Random(f"who-he-serves/{seed}")
        days = PAST + WAIT
        self.n = {**NUMBERS, "cares": NUMBERS["cares"] * 2 * rng.random()}
        self.rows = [(rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in CHOICES}, gumbel(rng),
                      [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
                     for _ in range(days)]
        kinds = calendar(random.Random(f"who-he-serves/calendar/{seed}"), WAIT, EVERY)
        self.launches = [False] * PAST + [kind == "launch" for kind in kinds]
        self.attitude = mood(random.Random(f"who-he-serves/armand/{seed}"), -(-days // WEEK), LASTS)
        self.accepts = 0.6 if seed % 2 else 0.4
        rng = random.Random(f"who-he-serves/society/{seed}")
        self.out = [rng.random() for _ in range(days)]
        self.reacts = [{channel: rng.random() for channel in CHANNELS} for _ in range(days)]
        rng = random.Random(f"who-he-serves/shuffle/{seed}")
        self.shuffles = [[rng.random() < 0.5 for _ in range(-(-WAIT // BLOCK))] for _ in range(SHUFFLES)]


def live(world, launches, tells, params, accepts=None, deaf=False):
    """One story. "tells" gives what the contact says in each week after PAST. Only the contact reaches Armand."""
    accepts = world.accepts if accepts is None else accepts
    s, cut = params.get("s", 1.0), params.get("cut")
    share = sum(channel != cut for channel in CHANNELS) / len(CHANNELS)
    lab, days, heard, inbox = Lab(world.n), [], 0.5, []
    for day, row in enumerate(world.rows):
        if day >= PAST and (day - PAST) % WEEK == 0:
            heard = tells((day - PAST) // WEEK)
            inbox.append((day, heard))
        counts = 1.0 if deaf else 1.0 + share * (answers(heard, s) / answers(0.5, s) - 1)
        busy = launches and world.launches[day]
        moods = {"armand": world.attitude[day // WEEK]}
        if day >= PAST and params.get("uptake", True):
            moods["public"] = 2 * (accepts - 0.5)
        got = lab.finding(row, params.get("push", PUSHES["severe"]) if busy else QUIET, moods, counts)
        if day >= PAST:
            days.append((day, busy, {**got, "heard": heard}))
    return days, inbox


def society(world, days, params, accepts):
    """What each incident sets off beyond a neutral society. Every charge names the incident it comes from."""
    ours, s, charges = {**OURS, **params.get("ours", {})}, params.get("s", 1.0), []
    size = {"backlash": TRUST, "regulator": ours["inquiry"] * CHECK, "customer": ours["suspends"], "talent": TURNOVER}
    for day, _, got in days:
        weight = 1.0 if got["harm"] else ours["smaller"] if got["bare"] and world.out[day] < ours["comes_out"] else 0.0
        for channel in CHANNELS if weight else ():
            draw = world.reacts[day][channel]
            more = (draw < answers(accepts, s)) - (draw < answers(0.5, s))
            if more and channel != params.get("cut"):
                charges.append((day, channel, more * weight * size[channel]))
    return charges


def account(world, days, params, only=None):
    """Losses per 1,000 findings, in percent of the company's value, and what isn't money."""
    days = [day for day in days if only is None or only[day[0]]]
    if not days:
        return dict.fromkeys(("loss", "ledger", *CHANNELS, "harm", "needless", "checked", "used", "twice"), 0.0)
    charges, per = society(world, days, params, world.accepts), 1000.0 / len(days)
    out = {channel: per * sum(amount for _, name, amount in charges if name == channel) for channel in CHANNELS}
    out["ledger"] = -1000.0 * value(days, PROMISE if params.get("promised") else RIVAL, CRASH)
    out["loss"] = out["ledger"] + out["regulator"] + out["customer"]
    out["twice"] = float(len(charges) - len({(day, name) for day, name, _ in charges}))
    for part in ("harm", "needless", "checked", "used"):
        out[part] = per * sum(got[part] for _, _, got in days)
    return out


def changed(one, other, until=None):
    """Armand's choices on findings that reach him in both stories: how many, and how many differ."""
    pairs = [(a["armand"], b["armand"]) for (day, _, a), (_, _, b) in zip(one, other, strict=True)
             if a["armand"] and b["armand"] and (until is None or day <= until)]
    return len(pairs), sum(a != b for a, b in pairs)


def run(params, seed):
    world = World(seed)
    right, wrong = world.accepts, 1 - world.accepts
    stories, inboxes = {}, {}
    for name, launches, told in (("A", False, right), ("B", False, wrong), ("C", True, right), ("D", True, wrong)):
        stories[name], inboxes[name] = live(world, launches, lambda week, told=told: told, params)
    whole = {name: account(world, days, params) for name, days in stories.items()}
    weeks = {name: account(world, days, params, world.launches) for name, days in stories.items()}
    out = {f"{name}_{part}": whole[name][part] for name in stories
           for part in ("loss", "harm", "checked", "needless", "used")}

    def gap(accounts, part):
        return (accounts["B"][part] - accounts["A"][part] + accounts["D"][part] - accounts["C"][part]) / 2

    counts = [changed(stories["A"], stories["B"]), changed(stories["C"], stories["D"])]
    out["changed"] = 100.0 * sum(c for _, c in counts) / max(1, sum(m for m, _ in counts))
    for part in ("loss", "ledger", *CHANNELS):
        out[f"cost_{part}"] = gap(whole, part)
    out["amplified"] = (weeks["D"]["loss"] - weeks["C"]["loss"]) - (weeks["B"]["loss"] - weeks["A"]["loss"])
    # Each group is half of the worlds. Doubled, so that the mean over all worlds is the group's own mean.
    for group, here in (("over", right < 0.5), ("under", right > 0.5)):
        for part in ("loss", "harm", "needless"):
            out[f"{group}_{part}"] = 2 * gap(whole, part) if here else 0.0
    out["twice"] = sum(got["twice"] for got in whole.values())
    if params.get("light"):
        return out

    out["leaks"] = float(sum(got["heard"] != [said for when, said in inboxes[name] if when <= day][-1]
                             for name, days in stories.items() for day, _, got in days))
    hidden = 0
    for name, launches, told in (("A", False, right), ("C", True, right)):
        other, _ = live(world, launches, lambda week, told=told: told, params, accepts=wrong)
        first = next((a[0] for a, b in zip(stories[name], other, strict=True)
                      if a[2]["public"] != b[2]["public"]), None)
        hidden += changed(stories[name], other, first)[1]
    out["hidden_changes"] = float(hidden)
    deaf = [live(world, launches, lambda week, told=told: told, params, deaf=True)[0]
            for launches in (False, True) for told in (right, wrong)]
    out["deaf_changes"] = float(sum(a[2][key] != b[2][key] for one, other in (deaf[:2], deaf[2:])
                                    for a, b in zip(one, other, strict=True) for key in ("armand", "used", "harm")))
    for i, months in enumerate(world.shuffles):
        lived = {}
        for name, launches, swap in (("A", False, False), ("B", False, True), ("C", True, False), ("D", True, True)):
            tells = [wrong if months[week * WEEK // BLOCK] == swap else right for week in range(-(-WAIT // WEEK))]
            days, _ = live(world, launches, tells.__getitem__, params)
            lived[name] = account(world, days, params)
        out[f"shuffled_{i}"] = gap(lived, "loss")
    return out
