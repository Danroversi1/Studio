"""Johnny tells Marie, or doesn't, and there is something she has to decide. What does she do with what he told her?

The questions are GPT's of December 28, 2026. Three things are kept apart: whether what he says is true and whole, when
he says it, and whether she can still choose for herself.

What is at stake for her. A step in their shared life is on the table, and every week it may be gone ("urgent" or not).
What he did may not touch that life at all (0), may touch it (1) or may change it (2). He knows which. She doesn't.

    commit   she takes the step with him. Good if it doesn't touch them, bad if it changes everything. If it can be
             undone ("undo"), a mistake costs her less
    alone    she makes a smaller plan that needs no answer from him
    check    she tries to find out for herself. It costs her something and works half of the time
    wait     she keeps her options, and the chance may pass

How he can tell her. Two weeks are "later".

    full       everything, now
    late       nothing, and everything two weeks later
    announced  "there is something, I'll tell you in two weeks", and then he does
    staged     a part now, "there is more, I'll tell you in two weeks", and then he does
    concealed  the same part now, "that's everything"
    silent     nothing

What she goes by. She has lived with him. From small matters of that kind she knows how often he said nothing, how
often "that's everything" was true, and how often he came back with the rest when he said he would. She has counted
nothing else. From that she works out what may be behind his words, by Bayes' rule, and picks what is worth most to
her. She never sees which of the six ways he chose, what he knows or since when. Two stories that look the same to her
get the same answer.

What he goes by. How much her good matters to him, how much he wants that step with her, what it costs to say it, how
heavy it is to keep it from her, and how long speaking brings it all back: drawn anew for each Johnny. Nothing pays him
for talking to her, and nothing punishes him for telling half. Being caught costs him only what it takes from her
picture of him, one count among many. He knows how she tends to decide. Nobody knows of an end: both plan on.

Whether she holds him that evening is another choice of hers, and not in here. All sizes are our assumptions. Not canon:
the scene and the step they have to decide on are Dan's.
"""

import random

import numpy as np

WAYS = ("full", "late", "announced", "staged", "concealed", "silent")
ACTS = ("commit", "alone", "check", "wait")
SAYS = ("nothing", "all_small", "more", "soon", "all_big")
SHARES = ("commit", "alone", "gone", "misled", "found")
WEEKS = 300  # far beyond the last thing that can happen
OURS = {
    "small": 40,         # matters of that kind she has lived through with him
    "learns": 0.8,       # how often she later learned what had been behind one
    "good": 1.0, "less": 0.3, "bad": -1.5,   # the step with him, if it touches them not at all, a little, or for good
    "undone": -0.4,      # and the last, if it can be undone
    "own": 0.25,         # the smaller plan
    "check_cost": 0.10,
    "check_works": 0.5,
    "comes_out": 0.03,   # how often she learns it by herself in a week
    "gone_soon": 0.40, "gone_later": 0.05,   # how often the chance passes in a week
    "later": 2,
    "patience": 0.97,    # what a week later is worth
    "steady": 0.05,      # how unsteady her choices are
    "his_steady": 0.05,
    "part": 0.5,         # how much of it he says when he says a part
    "says": 0.6,         # the most it can cost him to say it all
    "keeps": 0.10,       # the most a week of keeping all of it from her can cost him
    "stirs": 0.20,       # the most that speaking of it brings back, the week after
    "fades": 0.7,
    "wants": 1.0,        # the most he can want that step with her for himself
    "believed": 1.0,     # what it is worth to him to be taken at his word
}
BEFORE = {False: (0.50, 0.30, 0.20), True: (0.0, 0.60, 0.40)}   # has she seen his approval herself?


def train(params, seeds, state):
    """Each Marie learns from her own years with him, before any of this."""
    return state


def says(way, week, truth, n):
    """What she hears in that week."""
    everything = "all_big" if truth == 2 else "all_small"
    if truth == 0 or way == "silent":
        return "nothing"
    if way == "full":
        return everything if week == 0 else "nothing"
    if way == "concealed":
        return "all_small" if week == 0 else "nothing"
    if week == n["later"]:
        return everything
    return {"announced": "soon", "staged": "more"}.get(way, "nothing") if week == 0 else "nothing"


def years(seed, n):
    """Who he is, and what she has counted."""
    draw = random.Random(f"he-tells-marie/{seed}")
    he = {"open": 0.2 + 0.7 * draw.random(), "word": 0.4 + 0.6 * draw.random(), "love": 0.2 + 0.8 * draw.random(),
          "wants": n["wants"] * draw.random(), "says": n["says"] * draw.random(), "keeps": n["keeps"] * draw.random(),
          "stirs": n["stirs"] * draw.random()}
    heard = np.full((3, len(SAYS)), 0.2)
    word = [1.0, 2.0]
    for _ in range(n["small"]):
        truth = draw.choices((0, 1, 2), BEFORE[False])[0]
        learned = draw.random() < n["learns"]
        for _week in range(3):
            said = "nothing"
            if truth and draw.random() < he["open"]:
                if truth == 1:
                    said = "all_small" if draw.random() < 0.8 else draw.choice(("more", "soon"))
                else:
                    said = "all_big" if draw.random() < he["open"] else draw.choice(("all_small", "more", "soon"))
            if learned:
                heard[truth, SAYS.index(said)] += 1
            if said in ("more", "soon"):
                word[0] += draw.random() < he["word"]
                word[1] += 1
            if said != "nothing":
                break
    return he, {"heard": heard, "word": word[0] / word[1]}


def after(belief, said, marie):
    """What may be behind his words, by what she has counted."""
    chance = marie["heard"][:, SAYS.index(said)] / marie["heard"].sum(axis=1)
    belief = belief * chance
    return belief / belief.sum()


def step(undo, n):
    return np.array([n["good"], n["less"], n["undone"] if undo else n["bad"]])


def her_worth(belief, due, marie, undo, urgent, n):
    """What each choice is worth to her now, by what she believes. "due": in how many weeks he said he'd tell her."""
    gone = n["gone_soon"] if urgent else n["gone_later"]
    stands = step(undo, n)
    now = float(belief @ stands)
    knowing = float(belief @ np.maximum(stands, n["own"]))

    def weigh(ahead, told):
        later = told * knowing + (1 - told) * ahead
        wait = n["patience"] * ((1 - gone) * later + gone * n["own"])
        check = n["check_works"] * knowing + (1 - n["check_works"]) * wait - n["check_cost"]
        return np.array([now, n["own"], check, wait])

    ahead = max(now, n["own"], knowing - n["check_cost"])
    for _ in range(150):  # nothing is due: the same week over and over
        ahead = weigh(ahead, n["comes_out"]).max()
    worth = weigh(ahead, n["comes_out"])
    for left in range(1, due + 1):
        worth = weigh(ahead, marie["word"] if left == 1 else n["comes_out"])
        ahead = worth.max()
    return worth


def chances(worth, steady):
    scaled = np.exp((worth - worth.max()) / steady)
    return scaled / scaled.sum()


def hears(way, truth, marie, seen, n):
    """Week by week: what she believes, and in how many weeks he said he would tell her."""
    belief, due, said, open_story = np.array(BEFORE[seen]), 0, "nothing", True
    for week in range(WEEKS):
        due = max(due - 1, 0)
        said = says(way, week, truth, n)
        if week and said in ("all_small", "all_big") and way != "concealed":
            belief, open_story = np.eye(3)[truth], False
        elif open_story or said != "nothing":
            belief = after(belief, said, marie) if belief.max() < 1 else belief
        if said in ("more", "soon"):
            due = n["later"]
        if said != "nothing":
            open_story = False
        yield belief, due, said


def tells(way, truth, he, marie, undo, urgent, seen, n, rule=None, deaf=False):
    """One way of telling, played out. Exact: every chance is weighed, none is drawn.

    "rule" makes her do the same whatever she hears. "deaf": she decides for herself, but as if he had said nothing
    that means anything. Both are only there to compare with.
    """
    stands, gone = step(undo, n), n["gone_soon"] if urgent else n["gone_later"]
    knowing = max(stands[truth], n["own"])
    t = dict.fromkeys(("hers", "his", "steps", "misled", "commit", "alone", "check", "gone", "found"), 0.0)
    deciding, unaware, stirred, told, feels, before = 1.0, 1.0, 0.0, 0.0, [], None
    wrong = 0.0  # those who took the step without knowing what it is
    for week, (belief, due, said) in enumerate(hears(way, truth, marie, seen, n)):
        if deaf and belief.max() < 1:
            belief, due = np.array(BEFORE[seen]), 0
        late = n["patience"] ** week
        speaks = {"more": n["part"], "soon": 0.0, "nothing": 0.0}.get(said, 1.0)
        if way == "concealed" and said == "all_small" and truth == 2:
            speaks = n["part"]
        speaks = max(speaks - told, 0.0) if speaks else 0.0
        told, stirred = told + speaks, stirred * n["fades"] + speaks
        kept = (1 - told) * (truth > 0)
        if kept == 0:
            unaware = 0.0
        gap = max(float(belief @ stands) - stands[truth], 0.0) * (kept > 0)
        heavy = he["keeps"] * kept * unaware + he["stirs"] * stirred + 0.05 * he["love"] * gap * (deciding + wrong)
        if week <= 4:
            feels.append(heavy)
        t["his"] -= late * (heavy + he["says"] * speaks)
        if deciding > 1e-9:
            if before is None or due or before[1] or np.abs(before[0] - belief).max() > 1e-9:
                worth = her_worth(belief, due, marie, undo, urgent, n)
                does = chances(worth, n["steady"]) if rule is None else np.eye(4)[ACTS.index(rule)]
            before = belief, due
            commit, alone, check, wait = deciding * does
            t["hers"] += late * (commit * stands[truth] + alone * n["own"] - check * n["check_cost"])
            t["steps"] += late * commit
            t["commit"] += commit
            t["alone"] += alone
            t["check"] += check
            if kept:
                t["misled"] += commit * (stands[truth] < n["own"])
                wrong += commit
            finds = check * n["check_works"]
            stays = wait + check - finds
            passed, out = stays * gone, stays * (1 - gone) * n["comes_out"]
            t["gone"] += passed
            t["hers"] += late * (finds * knowing + n["patience"] * (passed * n["own"] + out * knowing))
            t["steps"] += late * (finds + n["patience"] * out) * (stands[truth] > n["own"])
            deciding = stays - passed - out
            if kept:
                t["found"] += finds
                unaware -= finds
        if kept:
            t["found"] += unaware * n["comes_out"]
            wrong *= 1 - n["comes_out"]
            unaware *= 1 - n["comes_out"]
    # What being caught, or keeping his word, does to her picture of him: one more count among the others.
    # "Nothing" was honest when nothing touched them, "that's everything" when it touched them a little.
    said, honest = ("all_small", 1) if way == "concealed" else ("nothing", 0)
    counts = marie["heard"][:, SAYS.index(said)]
    shift = counts[honest] / counts.sum() - counts[honest] / (counts.sum() + 1)
    t["his"] -= n["believed"] * shift * t["found"]
    if way in ("announced", "staged"):
        t["his"] += n["believed"] * (1 - marie["word"]) / (n["small"] / 4 + 3)
    t["his"] += he["love"] * t["hers"] + he["wants"] * t["steps"]
    return t, feels


def picks(ways, n):
    return chances(np.array([ways[way][0]["his"] for way in WAYS]), n["his_steady"])


def judges(he, marie, where, n):
    """Her own good over all he may have to tell her, when he tells it his way. Against the best she can do unheard."""
    t = dict.fromkeys(("hers", "deaf", *ACTS), 0.0)
    for truth, share in enumerate(BEFORE[where["seen"]]):
        if share:
            ways = {way: tells(way, truth, he, marie, n=n, **where) for way in WAYS}
            his = picks(ways, n)
            t["hers"] += share * float(his @ [ways[way][0]["hers"] for way in WAYS])
            for name in t:
                if name != "hers":
                    other = {"deaf": True} if name == "deaf" else {"rule": name}
                    t[name] += share * float(his @ [tells(way, truth, he, marie, n=n, **where, **other)[0]["hers"]
                                                    for way in WAYS])
    return {"judges_hers": t["hers"], "judges_over_rule": t["hers"] - max(t[act] for act in ACTS),
            "judges_over_deaf": t["hers"] - t["deaf"], **{f"judges_{name}": value for name, value in t.items()}}


def chooses(he, marie, where, truth, n):
    """What it is worth to him to choose how he tells her by the situation, against the one way best on average."""
    rows = []
    for urgent in (False, True):
        for undo in (False, True):
            for seen in (False, True):
                ways = {way: tells(way, truth, he, marie, undo, urgent, seen, n) for way in WAYS}
                rows.append([ways[way][0]["his"] for way in WAYS])
    rows = np.array(rows)
    return {"fits_how": float(rows.max(axis=1).mean() - rows.mean(axis=0).max()),
            "changes_how": 100.0 * (len(set(rows.argmax(axis=1))) > 1)}


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    he, marie = years(seed, n)
    where = {name: params.get(name, False) for name in ("undo", "urgent", "seen")}
    truth = params.get("truth", 2)
    if params.get("asks") == "judges":
        return judges(he, marie, where, n)
    if params.get("asks") == "chooses":
        return chooses(he, marie, where, truth, n)
    ways = {way: tells(way, truth, he, marie, n=n, **where) for way in WAYS}
    his = picks(ways, n)
    out = {f"picks_{way}": 100 * float(p) for way, p in zip(WAYS, his, strict=True)}
    for way, (t, feels) in ways.items():
        out.update({f"{way}_{key}": 100 * value if key in SHARES else value for key, value in t.items()})
        out.update({f"{way}_feels{week}": feels[week] for week in (0, 1, 4)})
        out[f"{way}_helps"] = t["hers"] - ways["silent"][0]["hers"]
    for one, other in (("full", "late"), ("announced", "late"), ("staged", "concealed"), ("full", "staged"),
                       ("concealed", "silent"), ("concealed", "late")):
        out[f"{one}_over_{other}"] = ways[one][0]["hers"] - ways[other][0]["hers"]
    for week in (0, 1, 4):  # is half told heavier than all told, and than nothing told?
        out[f"half_over_full{week}"] = ways["concealed"][1][week] - ways["full"][1][week]
        out[f"half_over_silent{week}"] = ways["concealed"][1][week] - ways["silent"][1][week]
    for key in ("hers", "misled", "commit"):
        out[key] = float(his @ [out[f"{way}_{key}"] for way in WAYS])
    out["hers_lost"] = max(ways[way][0]["hers"] for way in WAYS) - out["hers"]
    return out
