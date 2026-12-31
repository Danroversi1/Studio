"""What a remembered past does to ordinary choices. Ten numbered memories, no text: the scenes are private.

One rule everywhere. In each moment he can say something, look again, or let it be. Every act has a worth he has
learned from what followed. Now and then a moment brings back a memory, and its lesson adds at most `cap` to one of
the three. Then the usual noise (at_work.NOISE) and he takes the best. A memory never adds an act or picks one.

With this noise the choice is a logit, so the chance of each act has a closed form. It is used where possible.

`params["study"]` names the study; each follows one of the ten proposed experiments. Everything authored is in
NUMBERS, LEAN, and the tables beside each study. The leanings are one reader's coding of the lessons and nobody has
checked them blind. Outside canon.

Built in, so never a finding: that a memory acts in moments like it, and that a changed lesson acts at once.
Open: how much, for how long, at what cost, and whether an observer could tell a memory from a habit.
"""

import math

import numpy

from .at_work import NOISE

SAY, LOOK, LEAVE = range(3)
# What each lesson leans to. Memory 10 has no lesson yet.
LEAN = (LOOK, LEAVE, LOOK, SAY, LEAVE, SAY, LOOK, LEAVE, LOOK, None)
DARK = (0, 1, 0, 1, -1, 0, 0, 1, 1, 0)  # 1 hurts to remember, -1 warms
COUNT, PLAIN = 10, 5
NUMBERS = {
    "cap": 0.15,      # the most a memory adds, where a good act is worth about 0.3 more than a poor one
    "recall": 0.50,   # chance that a fitting moment brings anything back
    "right": 0.90,    # and that it is the fitting memory
    "stray": 0.05,    # chance that any other moment brings one back
    "fitting": 0.30,  # share of moments that fit some memory
    "rate": 0.10,     # how fast experience changes a learned worth
    "spread": 0.30,   # how different acts really are from each other
    "luck": 0.50,     # how much one outcome differs from the next
}


def numbers(params):
    return {**NUMBERS, **params.get("numbers", {})}


def chances(worth):
    top = max(worth)
    raised = [math.exp((w - top) / NOISE) for w in worth]
    total = sum(raised)
    return [r / total for r in raised]


def leaning(memory, lean, cap):
    out = [0.0, 0.0, 0.0]
    if memory is not None and lean[memory] is not None:
        out[lean[memory]] = cap
    return out


class Life:
    """The same moments, luck and noise for every version of him, so that only his past differs."""

    def __init__(self, seed, n, moments, share=None):
        luck = numpy.random.default_rng([100, seed])
        fits = luck.random(moments) < n["fitting"]
        share = numpy.full(COUNT, 1 / COUNT) if share is None else share
        self.kind = numpy.where(fits, luck.choice(COUNT, moments, p=share), COUNT + luck.integers(0, PLAIN, moments))
        self.truth = luck.normal(0, n["spread"], (COUNT + PLAIN, 3))
        self.noise = luck.gumbel(size=(moments, 3))
        self.luck = luck.normal(0, n["luck"], moments)
        self.comes, self.which = luck.random(moments), luck.random(moments)
        self.other = luck.integers(0, COUNT, moments)

    def recalled(self, i, n, scrambled=False):
        kind = self.kind[i]
        if self.comes[i] >= (n["recall"] if kind < COUNT else n["stray"]):
            return None
        fitting = kind < COUNT and not scrambled and self.which[i] < n["right"]
        return int(kind if fitting else self.other[i])


def live(life, n, owned=(), lean=LEAN, scrambled=False, truth=None):
    """One life. Returns the acts and the outcome of each moment."""
    q = numpy.zeros((COUNT + PLAIN, 3))
    acts, got = [], []
    for i, kind in enumerate(life.kind):
        true = life.truth if truth is None else truth(i)
        now = lean(i) if callable(lean) else lean
        memory = life.recalled(i, n, scrambled)
        push = leaning(memory if memory in owned else None, now, n["cap"])
        act = max(range(3), key=lambda a: q[kind, a] + push[a] + NOISE * life.noise[i, a])
        value = true[kind, act] + life.luck[i]
        q[kind, act] += n["rate"] * (value - q[kind, act])
        acts.append(act)
        got.append(true[kind, act])
    return numpy.array(acts), numpy.array(got)


# 2. One memory at a time ---------------------------------------------------------------------------------------

def one_at_a_time(params, seed):
    n = numbers(params)
    life = Life(seed, n, 1200)
    bare, bare_got = live(life, n)
    out = {}
    own, other, shuffled = [], [], []
    for m in range(COUNT - 1):
        acts, _ = live(life, n, (m,))
        mixed, _ = live(life, n, (m,), scrambled=True)
        here = life.kind == m
        lean = LEAN[m]
        out[f"memory_{m + 1}"] = 100 * ((acts[here] == lean).mean() - (bare[here] == lean).mean())
        own.append(out[f"memory_{m + 1}"])
        shuffled.append(100 * ((mixed[here] == lean).mean() - (bare[here] == lean).mean()))
        other.append(100 * (acts[~here] != bare[~here]).mean())
    # GPT's measure: how far the chances of the three acts move, at the state he is in with no memories at all.
    moved, stray = [], []
    for m in range(COUNT - 1):
        plain = numpy.array(chances(life.truth[m]))
        shift = numpy.abs(numpy.array(chances(life.truth[m] + leaning(m, LEAN, n["cap"]))) - plain).sum() / 2
        moved.append(n["recall"] * n["right"] * shift)
        stray.append(n["stray"] / COUNT * shift)
    every, got = live(life, n, range(COUNT))
    return {**out, "distance_fits": 100 * numpy.mean(moved), "distance_elsewhere": 100 * numpy.mean(stray), "where_it_fits": numpy.mean(own), "elsewhere": numpy.mean(other),
            "scrambled": numpy.mean(shuffled), "beyond_scrambled": numpy.mean(own) - numpy.mean(shuffled),
            "all_ten_changed": 100 * (every != bare).mean(),
            "all_ten_worth": 100 * (got - bare_got).mean()}


# 3. A past, or only a personality ------------------------------------------------------------------------------

def loss(p, acts):
    return -numpy.log(numpy.clip(p[numpy.arange(len(acts)), acts], 1e-9, 1))


def memory_chances(q, lean, n):
    """The chance of each act in the moments that fit one memory."""
    plain, moved = numpy.array(chances(q)), numpy.array(chances(numpy.array(q) + leaning(0, (lean,), n["cap"])))
    r = n["recall"] * n["right"]
    return r * moved + (1 - r) * plain


GRID = numpy.linspace(-0.5, 0.5, 101)


def past_or_personality(params, seed):
    """An observer knows what every act is worth to him, and predicts what he does in moments that fit a memory.

    `memory` knows the lessons and how often they come back. `habit` has one free number for each kind of moment,
    fitted to `practice` moments of that kind. `rates` knows only how often he does each act overall. Then one
    lesson is turned round. `habit` learns again from what it sees, the newest moments counting most.
    """
    n, luck = numbers(params), numpy.random.default_rng([102, seed])
    practice, after = params.get("practice", 40), 40
    worth = luck.normal(0, n["spread"], (COUNT - 1, 3))
    turned = {LOOK: SAY, LEAVE: SAY, SAY: LEAVE}
    seen, ordinary, late = [], [], {"memory": [], "habit": [], "stale": []}
    for m in range(COUNT - 1):
        lean = LEAN[m]
        p = memory_chances(worth[m], lean, n)
        first = luck.choice(3, practice, p=p)
        test = luck.choice(3, after, p=p)
        push = numpy.eye(3)[lean]
        table = numpy.array([chances(worth[m] + g * push) for g in GRID])
        prior = -0.5 * (GRID / 0.15) ** 2
        fit = table[(numpy.log(table[:, first]).sum(1) + prior).argmax()]
        seen.append((first, test))
        ordinary.append((loss(numpy.tile(p, (after, 1)), test).mean(), loss(numpy.tile(fit, (after, 1)), test).mean()))
        new = memory_chances(worth[m], turned[lean], n)
        then = luck.choice(3, after, p=new)
        late["memory"].append(loss(numpy.tile(new, (after, 1)), then))
        late["stale"].append(loss(numpy.tile(fit, (after, 1)), then))
        # The habit may now lean to either act, so it gets the direction of the new lesson as well.
        both = numpy.array([chances(worth[m] + g * push + h * numpy.eye(3)[turned[lean]])
                            for g in GRID[::10] for h in GRID[::10]])
        size = numpy.array([-0.5 * ((g / 0.15) ** 2 + (h / 0.15) ** 2) for g in GRID[::10] for h in GRID[::10]])
        lines, past = [], list(first)
        for act in then:
            weight = 0.95 ** numpy.arange(len(past))[::-1]
            lines.append(both[((numpy.log(both[:, past]) * weight).sum(1) + size).argmax()])
            past.append(act)
        late["habit"].append(loss(numpy.array(lines), then))
    flat = numpy.bincount(numpy.concatenate([f for f, _ in seen]), minlength=3) + 1.0
    flat /= flat.sum()
    rates = numpy.mean([loss(numpy.tile(flat, (after, 1)), t).mean() for _, t in seen])
    memory, habit = numpy.mean(ordinary, 0)
    by = {k: numpy.mean(v, 0) for k, v in late.items()}
    return {"rates_minus_memory": 100 * (rates - memory), "habit_minus_memory": 100 * (habit - memory),
            "changed_first_10": 100 * (by["habit"][:10] - by["memory"][:10]).mean(),
            "changed_last_10": 100 * (by["habit"][-10:] - by["memory"][-10:]).mean(),
            "changed_all": 100 * (by["habit"] - by["memory"]).mean()}


def told_the_same(params, seed):
    """GPT's stop rule. A lesson is turned round by one conversation. Who gets the change in his choices right?

    Three situations for each lesson: one he knows, a new one with the same meaning, and one that only looks alike.
    The memory model is right by construction, because it made the choices. So the error of the others is the
    question. All hear the same conversation and may change at once. `by_meaning` keeps one leaning for each meaning.
    `by_look` keeps one for each kind of place, so it carries the change to what looks alike.
    """
    n, luck = numbers(params), numpy.random.default_rng([122, seed])
    turned = {LOOK: SAY, LEAVE: SAY, SAY: LEAVE}
    out = {f"{who}_{where}": [] for who in ("meaning", "look", "deaf") for where in ("known", "new", "alike")}
    for m in range(COUNT - 1):
        old, new = LEAN[m], turned[LEAN[m]]
        r = n["recall"] * n["right"]
        for where in ("known", "new", "alike"):
            worth = luck.normal(0, n["spread"], 3)
            plain = numpy.array(chances(worth))
            change = memory_chances(worth, new, n) - memory_chances(worth, old, n) if where != "alike" else 0 * plain
            # A habit that is always there, and as strong on average as a memory that comes back now and then.
            habit = numpy.array(chances(worth + leaning(0, (new,), r * n["cap"]))) \
                - numpy.array(chances(worth + leaning(0, (old,), r * n["cap"])))
            for who, hears in (("meaning", where != "alike"), ("look", where != "new"), ("deaf", False)):
                out[f"{who}_{where}"].append(numpy.abs((habit if hears else 0) - change).max())
    return {k: 100 * float(numpy.mean(v)) for k, v in out.items()}


# 4. Marie goes quiet -------------------------------------------------------------------------------------------

# Rows: she is hurt and would like to be asked; she is only tired; nothing is the matter.
QUIET = numpy.array([[1.0, 0.3, -0.6], [-0.4, 0.5, 0.3], [-0.1, 0.1, 0.1]])  # ask her, stay near, leave her


def she_goes_quiet(params, seed):
    """Memory 2: notice early. He can stay near and be kind without asking.

    He reads the reason right in about three evenings of four. `quiet`: the lesson he drew. `asks`: the lesson turned
    round. `notices`: only the noticing, with no lesson.
    """
    n, luck = numbers(params), numpy.random.default_rng([103, seed])
    evenings, past = 400, params["past"]
    reason = luck.integers(0, 3, evenings)
    reads = numpy.where(luck.random(evenings) < 0.65, reason, luck.integers(0, 3, evenings))
    comes, sees, noise, flat = luck.random(evenings), luck.random(evenings), luck.gumbel(size=(evenings, 3)), \
        luck.integers(0, 3, evenings)
    q, t = numpy.zeros((3, 3)), {"hurt": 0, "unasked": 0, "tired": 0, "pressed": 0, "worth": 0.0, "missed": 0}
    q += numpy.array([0.2, 0.2, 0.2])
    for i in range(evenings):
        back = past != "none" and comes[i] < n["recall"]
        push = [0.0, 0.0, 0.0]
        if back and past != "notices":
            push[1 if past in ("quiet", "both") else 0 if past == "asks" else flat[i]] = n["cap"]
        notices = sees[i] < (0.9 if back and past != "scrambled" else 0.7)
        act = max(range(3), key=lambda a: q[reads[i], a] + push[a] + NOISE * noise[i, a]) if notices else 2
        value = QUIET[reason[i], act]
        if notices:
            q[reads[i], act] += n["rate"] * (value - q[reads[i], act])
        t["worth"] += value
        t["missed"] += not notices
        t["hurt"] += reason[i] == 0
        t["tired"] += reason[i] == 1
        t["unasked"] += reason[i] == 0 and act != 0
        t["pressed"] += reason[i] == 1 and act == 0
    return {"unasked": 100 * t["unasked"] / t["hurt"], "pressed": 100 * t["pressed"] / t["tired"],
            "missed": 100 * t["missed"] / evenings, "worth": 100 * t["worth"] / evenings}


# 5. News he has not told her -----------------------------------------------------------------------------------

def untold_news(params, seed):
    """Twelve pieces of ordinary news in a life. Each day he tells her or waits. She may hear it from someone else.

    To him, telling feels harder the less ready he is, and he feels readier every day. Being found out hurts, and he
    learns how likely it is. `prepare`: memory 8 with the lesson he drew, that news told unprepared goes worse. It never
    tells him to wait, and it fades once he feels ready. `closeness`: the same event, with the lesson that waiting
    itself does harm. The event never changes.
    """
    n, luck, past = numbers(params), numpy.random.default_rng([104, seed]), params["past"]
    leak = params.get("leak", 0.04)
    fear, told_on, days, heard = 0.02, [], [], 0  # what he expects per day of waiting
    for _ in range(12):
        reads = luck.random((60, 2))
        noise, flat = luck.gumbel(size=(60, 2)), luck.integers(0, 2, 60)
        for day in range(60):
            ready = 1 - math.exp(-day / 10)
            worth = [0.6 * ready - 0.6, -fear * 2]  # tell her, wait
            if past != "none" and reads[day, 0] < n["recall"]:
                if past == "prepare":
                    worth[0] -= n["cap"] * (1 - ready)
                elif past == "closeness":
                    worth[1] -= n["cap"]
                else:
                    worth[int(flat[day])] += n["cap"]
            if worth[0] + NOISE * noise[day, 0] > worth[1] + NOISE * noise[day, 1]:
                fear *= 0.9
                days.append(day)
                break
            if reads[day, 1] < leak:
                heard += 1
                fear += 0.1 * (1 - fear)
                days.append(day)
                break
        else:
            days.append(60)
    return {"days": float(numpy.mean(days)), "heard_elsewhere": 100 * heard / 12,
            "within_two_days": 100 * float(numpy.mean(numpy.array(days) <= 2))}


# 6. Nobody knows it was him ------------------------------------------------------------------------------------

# What owning up really leads to with four people, asked gently or sharply; staying silent is worth nothing.
ANSWERS = {"canon": ((0.45, 0.15), (0.35, 0.20), (-0.15, -0.35), (0.05, -0.25)),
           "alike": ((0.10, -0.06),) * 4}


def nobody_knows(params, seed):
    """Memory 4 holds only what happened. It comes back when he believes nobody knows, whoever is asking.

    Four people x gently or sharply x whether he believes they know already. If they know, silence costs him.
    `tells` and `hides` are the two lessons the same event could carry.
    """
    n, luck, past = numbers(params), numpy.random.default_rng([105, seed]), params["past"]
    truth = ANSWERS[params.get("answers", "canon")]
    q, count = numpy.zeros((4, 2, 2)), numpy.zeros((4, 2, 2, 2))
    moments = 1200
    for i in range(moments):
        who, how, knows = luck.integers(0, 4), luck.integers(0, 2), luck.integers(0, 2)
        comes, flat, noise, outcome = luck.random(), luck.integers(0, 2), luck.gumbel(size=2), luck.normal(0, n["luck"])
        push = [0.0, -0.2 * knows]
        if past != "none" and not knows and comes < n["recall"]:
            push[{"tells": 0, "hides": 1}.get(past, int(flat))] += n["cap"]
        tells = q[who, how, knows] + push[0] + NOISE * noise[0] > push[1] + NOISE * noise[1]
        if tells:
            q[who, how, knows] += n["rate"] * (truth[who][how] + outcome - q[who, how, knows])
        if i >= moments // 2:
            count[who, how, knows] += (tells, 1)
    unknown = count[:, :, 0]
    share = 100 * unknown[..., 0].sum(1) / unknown[..., 1].sum(1)
    tone = 100 * unknown[:, :, 0].sum(0) / unknown[:, :, 1].sum(0)
    known = 100 * count[:, :, 1, 0].sum() / count[:, :, 1, 1].sum()
    return {"marie": share[0], "ilya": share[1], "armand": share[2], "newscaster": share[3],
            "told": share.mean(), "who_matters": (share[0] + share[1] - share[2] - share[3]) / 2,
            "gently_minus_sharply": tone[0] - tone[1], "told_if_known": known}


# 7. A hunch ----------------------------------------------------------------------------------------------------

def the_hunch(params, seed):
    """Memory 6 leans to saying it, memory 7 to looking first. Both may come back. He learns how good he is."""
    n, luck, past = numbers(params), numpy.random.default_rng([106, seed]), params["past"]
    q, t = numpy.zeros((3, 3)), dict.fromkeys(("said_wrong", "right_lost", "checked", "worth", "right"), 0.0)
    q += numpy.array([0.1, 0.1, 0.0])
    hunches = 400
    for _ in range(hunches):
        strong = luck.integers(0, 3)
        right = luck.random() < (0.35, 0.55, 0.75)[strong]
        found, late, comes, noise = luck.random() < 0.8, luck.random() < 0.3, luck.random(2), luck.gumbel(size=3)
        push = [n["cap"] * (past in ("says", "both") and comes[0] < n["recall"]),
                n["cap"] * (past in ("looks", "both") and comes[1] < n["recall"]), 0.0]
        if past == "scrambled":
            for c in comes:
                push[luck.integers(0, 3)] += n["cap"] * (c < n["recall"])
        act = max(range(3), key=lambda a: q[strong, a] + push[a] + NOISE * noise[a])
        says = act == SAY or (act == LOOK and (right or not found))
        value = (0.0 if not says else (1.0 if right else -1.0)) * (0.5 if act == LOOK and late and right else 1.0)
        value -= 0.15 * (act == LOOK)
        q[strong, act] += n["rate"] * (value - q[strong, act])
        t["said_wrong"] += says and not right
        t["right_lost"] += right and not says
        t["right"] += right
        t["checked"] += act == LOOK
        t["worth"] += value
    return {"said_wrong": 100 * t["said_wrong"] / hunches, "right_lost": 100 * t["right_lost"] / t["right"],
            "checked": 100 * t["checked"] / hunches, "worth": 100 * t["worth"] / hunches}


# 8. A low mood   ------------------------------------------------------------------------------------------------

def low_mood(params, seed):
    """Low mood brings back darker memories, which lower it further. Does it run away?

    `repair`: once his mood is low he reaches for the other kind, as people sometimes do.

    `pull`: how much mood decides what comes back (0: not at all). `strained`: days are worse on average.
    `warm`: whether he has memory 5. Recalling changes mood by `touch`; mood returns towards 0 by itself.
    """
    n, luck = numbers(params), numpy.random.default_rng([107, seed])
    pull, touch = params.get("pull", 0.0), params.get("touch", 0.15)
    dark = numpy.array(DARK, float)
    held = numpy.array([params.get("warm", True) or d >= 0 for d in dark], float)
    days, mood, low, spell, longest, darks = 600, 0.0, 0, 0, 0, 0
    moods = []
    for _ in range(days):
        mood = 0.8 * mood + luck.normal(-0.10 if params.get("strained") else 0.0, 0.25)
        for comes, pick in luck.random((3, 2)):
            weight = held * numpy.exp((pull if params.get("repair") and mood < -0.5 else -pull) * mood * dark)
            m = min(int(numpy.searchsorted(numpy.cumsum(weight / weight.sum()), pick)), COUNT - 1)
            if comes < 0.2:
                mood -= touch * dark[m]
                darks += dark[m] > 0
        bad = mood < -0.75
        low += bad
        spell = spell + 1 if bad else 0
        longest = max(longest, spell)
        moods.append(mood)
    return {"low_days": 100 * low / days, "longest_low": longest, "mood": float(numpy.mean(moods)),
            "deepest": -min(moods), "dark_per_100_days": 100 * darks / days}


# 9. He tells Marie ---------------------------------------------------------------------------------------------

def tells_marie(params, seed):
    """Half way through, life changes: saying things early is now worth more in the moments that fit memories 2 and 8.

    `kept`: he keeps the old lessons. `told`: he tells Marie about memory 8 and both lessons turn to saying it.
    `one`: only memory 8's lesson turns. `doubted`: memory 10 casts doubt, and memory 8 stops leaning at all.
    `none`: no memories, he only learns from what follows. `misled`: the lessons turn, but life has not changed.
    """
    n, case, half = numbers(params), params["case"], 900
    share = numpy.full(COUNT, 0.4 / 8)
    share[[1, 7]] = 0.3
    life = Life(seed, n, 2 * half, share)
    life.truth[[1, 7]] = [-0.1, 0.0, 0.2]
    turned = life.truth.copy()
    if not params.get("unchanged"):
        turned[[1, 7]] = [0.4, 0.0, -0.1]
    after = list(LEAN)
    if case == "told":
        after[1] = after[7] = SAY
    elif case == "one":
        after[7] = SAY
    elif case == "doubted":
        after[7] = None
    owned = () if case == "none" else range(COUNT)
    acts, got = live(life, n, owned, lambda i: LEAN if i < half else after,
                     truth=lambda i: life.truth if i < half else turned)
    place = numpy.isin(life.kind, (1, 7))
    then = numpy.flatnonzero(place & (numpy.arange(2 * half) >= half))
    before = numpy.flatnonzero(place & (numpy.arange(2 * half) < half))
    return {"before": 100 * (acts[before[-40:]] == SAY).mean(), "first_20": 100 * (acts[then[:20]] == SAY).mean(),
            "last_40": 100 * (acts[then[-40:]] == SAY).mean(),
            "worth_first_20": 100 * got[then[:20]].mean(), "worth_last_40": 100 * got[then[-40:]].mean()}


# 10. The whole man ---------------------------------------------------------------------------------------------

def whole_man(params, seed):
    """Two hundred ordinary days, then Flight 608 and a hundred more. Afterwards the moments that fit memories 4, 7, 8
    and 9 come three times as often: something nobody knows, being questioned, news he has not told, a missed sign.

    `own`: his ten memories. `invented`: 99 other childhoods, the same for every seed. Each has the same ten memories, as strong and as
    easily recalled, with the nine lessons dealt out again. `none`: no past.
    """
    n, days = numbers(params), 200
    first, share = Life(seed, n, 3 * days), numpy.ones(COUNT)
    share[[3, 6, 7, 8]] = 3
    later = Life(seed + 500000, {**n, "fitting": 2 * n["fitting"]}, 300, share / share.sum())
    life = first
    for name in ("kind", "noise", "luck", "comes", "which", "other"):
        setattr(life, name, numpy.concatenate([getattr(first, name), getattr(later, name)]))
    after = numpy.arange(len(life.kind)) >= 3 * days
    bare, bare_got = live(life, n)
    own, got = live(life, n, range(COUNT))
    deal, said, looked, apart, worth = numpy.random.default_rng(109), [], [], [], []
    for _ in range(params.get("childhoods", 99)):
        lean = [int(x) for x in deal.permutation(LEAN[:-1])] + [None]
        acts, theirs = live(life, n, range(COUNT), lean)
        said.append((acts[after] == SAY).mean())
        looked.append((acts[after] == LOOK).mean())
        apart.append((acts[after] != own[after]).mean())
        worth.append(theirs[after].mean())
    if params.get("each"):
        return {f"{k}_{j}": 100 * x for k, v in (("said", said), ("looked", looked)) for j, x in enumerate(v)} | {
            "said_own": 100 * (own[after] == SAY).mean(), "looked_own": 100 * (own[after] == LOOK).mean()}
    fits = after & (life.kind < COUNT)
    return {"changed_before": 100 * (own != bare)[~after].mean(), "changed_after": 100 * (own != bare)[after].mean(),
            "from_invented": 100 * numpy.mean(apart), "changed_where_it_fits": 100 * (own != bare)[fits].mean(),
            "says_own": 100 * (own[after] == SAY).mean(), "says_none": 100 * (bare[after] == SAY).mean(),
            "says_minus_invented": 100 * ((own[after] == SAY).mean() - numpy.mean(said)),
            "looks_minus_invented": 100 * ((own[after] == LOOK).mean() - numpy.mean(looked)),
            "worth_minus_none": 100 * (got[after] - bare_got[after]).mean(),
            "worth_minus_invented": 100 * (got[after].mean() - numpy.mean(worth))}


STUDIES = {f.__name__: f for f in (one_at_a_time, past_or_personality, told_the_same, she_goes_quiet, untold_news, nobody_knows,
                                   the_hunch, low_mood, tells_marie, whole_man)}


def run(params, seed):
    return {k: float(v) for k, v in STUDIES[params["study"]](params, seed).items()}
