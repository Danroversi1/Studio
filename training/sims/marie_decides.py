"""Marie decides for herself what to do when she knows. Does it depend on when he tells her, and on how?

Dan: "She needs to decide. This is a digital life exercise." When he tells her makes a difference, "also, how he
tells her". And: "He did the right thing telling the press, he now needs to tell the person he loves the most."

So on day PRESS Johnny has told the Newscaster, and the Newscaster has warned him: you need to tell her, or she
will find out on the show. The show is GRACE days later. The rest of the world is round 52's (world_env.py).

When he tells her ("when"): "before" the press, "that_night", on the "eve" of the show, or not at all ("show").
How he tells her ("how"):

- "whole": what he did, all of it.
- "halves": he makes it smaller than it was. She hears the rest on the show, unless she asks him first.
- "pours": all of it, and mostly how he can't live with himself. It relieves him, and she carries some of it.

From then on she decides, every day, what she does. She never leaves for good.

- "holds": she stays by him that day. It eases him. While she is badly hurt herself, it costs her.
- "asks": she makes him talk about it. It costs both of them that day, and it helps her afterwards. If he told
  her half of it, she learns the rest from him.
- "space": a day for herself, without him. It helps her most that day, and it gives him nothing. No evening.

Nobody tells her what to do. She has a plan for each way of hearing it, and she finds it herself: on couples and
crashes that are never scored she lives through every plan in PLANS, and keeps the one that is best for her. A plan
says for how many days she asks first, how much hurt is too much to hold him with, and how far his pain moves that
line. So on any day she still goes by how the two of them are. What she wants: good evenings, to carry little hurt,
and ("love") that he carries little too. Every couple has one of GROUPS Maries, who each decided from other stories. The
"blind" Marie has a single plan, the best whatever he did, and so shows what when and how change.

What each deed does to the two of them is our assumption. What she makes of it is not written anywhere. Her words
and the scene are for the director. Outside canon except how the line was deleted.
"""

from concurrent.futures import ProcessPoolExecutor

from . import at_work
from .he_chooses import mean, starts, world_for
from .she_leaves import Gone
from .world_env import World

PRESS, GRACE = 3, 7
WHEN = {"before": 1, "that_night": PRESS, "eve": PRESS + GRACE - 1, "show": None}
HOW = ("whole", "halves", "pours")
DEEDS = ("holds", "asks", "space")
WAYS = [(when, how) for when in WHEN for how in (HOW if WHEN[when] else HOW[:1])]
PLANS = [(asks, line, moved) for asks in range(4) for line in (0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 9.0)
         for moved in (0.0, 0.2, 0.4)]
GROUPS = 5
OURS = {
    "waiting": 0.5,   # what each week he kept it from her adds, in units of being told
    "second": 0.25,   # what it adds that the press knew before she did
    "rest": 0.5,      # the part he keeps back when he tells her half
    "worse": 2.0,     # how much more that part hurts when it comes from the show
    "shared": 0.25,   # what he puts on her when he pours it out
    "holding": 0.93,  # what a day of being held leaves of what he carries
    "costs": 0.03,    # what holding him costs her while she is badly hurt
    "asking": 0.03,   # what a day of asking costs each of them
    "answers": 0.90,  # what a day of asking leaves of her hurt
    "alone": 0.93,    # what a day of her own leaves of it
    "enough": 5,      # days of asking after which there is nothing more to learn
    "love": 0.5,      # what his pain weighs for her, next to her own
}


def decides(plan):
    asks, line, moved = plan

    def deed(sees):
        if sees["asked"] < asks:
            return "asks"
        return "space" if sees["hurt"] > line + moved * sees["his"] else "holds"

    return deed


ALWAYS = {name: (lambda sees, name=name: name) for name in DEEDS}


def lived(world, when, how, marie, ours):
    """60 days. Returns what she did and carried on each day since she knew."""
    home, unit = world.home, world.n["sensitivity"] * at_work.SURE
    knew, asked, owed, days = None, 0, 0.0, []
    tell_on, show_on = WHEN[when], PRESS + GRACE

    def tells(sees):
        return sees["who"] == "newscaster" and world.day == PRESS or sees["who"] == "marie" and world.day == tell_on

    while not world.over:
        if world.day + 1 == PRESS:  # they meet that day, whatever the calendar says
            world.learns("newscaster", "johnny", ("johnny", False))
        today = world.step({"johnny": tells, "newscaster": lambda sees: world.day >= show_on})
        world.home = home
        if knew is None and "marie" in world.knows:
            knew, by_show = world.day, world.knows["marie"][1] == "air"
            home.carried += unit * ours["waiting"] * (knew - 1) / 7 + unit * ours["second"] * (knew >= PRESS)
            if not by_show and how == "halves":
                owed = unit * ours["rest"]
                home.carried -= owed
            if not by_show and how == "pours":
                home.carried += unit * ours["shared"]
                world.johnny.hurt *= ours["holding"]
        if knew is None:
            continue
        if owed and world.day >= show_on:
            home.carried, owed = home.carried + ours["worse"] * owed, 0.0
        deed = marie({"asked": asked, "hurt": home.carried, "his": world.johnny.hurt / world.blow})
        if deed == "holds":
            world.johnny.hurt *= ours["holding"]
            home.carried += ours["costs"] * (not home.has_faith())
        elif deed == "asks":
            home.carried, owed = home.carried + owed, 0.0
            home.carried = home.carried * (ours["answers"] if asked < ours["enough"] else 1.0) + ours["asking"]
            world.johnny.hurt += ours["asking"]
            asked += 1
        else:
            home.carried *= ours["alone"]
            world.home = Gone(world.n)  # until tomorrow night
        days.append({"deed": deed, "hurt": home.carried, "his": world.johnny.hurt / world.blow,
                     "evening": today["evening"]})
    return knew, days


def wants(days, love):
    nights = [day["evening"]["value"] for day in days if day["evening"]]
    return 100 * (mean(nights) - mean([day["hurt"] for day in days]) - love * mean([day["his"] for day in days]))


CHANGES = {"waiting": (0.0, 1.0), "second": (0.0, 1.0), "worse": (1.0, 4.0), "holding": (0.90, 0.97),
           "answers": (0.80, 0.97), "alone": (0.90, 0.97), "love": (0.25, 1.0)}


def _tries(job):
    """What every plan is worth to her in one story, for every way of hearing it."""
    start, ours = job
    return [[wants(lived(World(start), when, how, decides(plan), ours)[1], ours["love"]) for plan in PLANS]
            for when, how in WAYS]


def best(rows):
    totals = [sum(values) for values in zip(*rows, strict=True)]
    return PLANS[max(range(len(PLANS)), key=lambda i: totals[i])]


def train(params, seeds, state):
    stories, learned = starts(seeds, state), {}
    with ProcessPoolExecutor() as pool:
        for change, value in [(None, None)] + [(name, value) for name, values in CHANGES.items() for value in values]:
            ours = {**OURS, **({change: value} if change else {})}
            worth = list(pool.map(_tries, [(start, ours) for start in stories], chunksize=2))
            learned[f"{change}/{value}" if change else "ours"] = [
                {"plans": {f"{when}/{how}": best([row[i] for row in worth[group::GROUPS]])
                           for i, (when, how) in enumerate(WAYS)},
                 "blind": best([values for row in worth[group::GROUPS] for values in row])}
                for group in range(GROUPS)]
    return {**state, "marie_decides": learned}


def run(params, seed):
    ours = {**OURS, **({params["ours"][0]: params["ours"][1]} if params.get("ours") else {})}
    who, when, how = params.get("marie", "marie"), params["when"], params.get("how", "whole")
    if who in ALWAYS:
        marie = ALWAYS[who]
    else:
        name, value = params.get("ours") or (None, None)
        known = params["state"]["marie_decides"]
        mine = known["ours" if name is None or value == OURS[name] else f"{name}/{value}"][seed % GROUPS]
        marie = decides(mine["blind"] if who == "blind" else mine["plans"][f"{when}/{how}"])
    world = world_for(params, seed)
    knew, days = lived(world, when, how, marie, ours)
    first = days[:7]
    back = next((i for i in range(len(days)) if all(day["deed"] == "holds" for day in days[i:i + 7])), len(days))
    nights = [day["evening"] for day in days if day["evening"]]
    return {
        **{f"first_{deed}": 100.0 * (days[0]["deed"] == deed) for deed in DEEDS},
        **{f"week_{deed}": 100 * mean([day["deed"] == deed for day in first]) for deed in DEEDS},
        **{f"all_{deed}": 100 * mean([day["deed"] == deed for day in days]) for deed in DEEDS},
        "back": float(back),
        "knew": float(knew),
        "hurt_first": 100 * days[0]["hurt"],
        "hurt": 100 * mean([day["hurt"] for day in days]),
        "his": 100 * mean([day["his"] for day in days]),
        "nights": 100 * mean([night["value"] for night in nights]),
        "wants": wants(days, ours["love"]),
        "late_hurt": 100 * mean([day["hurt"] for day in days[-14:]]),
    }
