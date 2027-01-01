"""Two people learn of the same problem. Does either of them deal with it?

One is enough. Doing it costs whoever does it some effort, and each would rather that the other did it: a volunteer's
dilemma. What each knows about the other differs. The question is GPT's of December 28, 2026; the steps of knowledge are
those of Thomas, De Freitas, DeScioli & Pinker 2016 (doi 10.1037/xge0000153), where people's readiness to help went up
and down with each step.

    alone      I know that the other doesn't know
    unsure     I know, and can't tell whether the other does
    they_know  I know that the other knows, and that they are unsure about me
    they_see   I know that the other knows that I know, and that they take me to be unsure of them
    both       we were told together
    said       we were told together, and the other says "I'll take it"
    unsaid     we were told together, here whoever means to do it says so, and the other said nothing

Nobody here reasons about what the other thinks. In ordinary matters, long before the crash, the two meet all of these
again and again, and each counts how often the other stepped in. Both learn at once, so each is a moving target for the
other. Then each does what is worth most by his own count: deal with it if the effort is less than what it is worth to him
that it gets done, times the chance that the other doesn't.

In "said" the word is kept as often as this person keeps their word. Who speaks first is chance.

"mistaken" is a moment that ordinary life taught neither: he is sure that both were told, and the other never heard of it.
Two people stand for any two. Outside canon, and every number is an assumption.
"""

import random

STEPS = ("alone", "unsure", "they_know", "they_see", "both", "said", "unsaid", "first")
OURS = {
    "least": 0.3, "most": 1.0,     # what it is worth to somebody that it gets done; the effort lies between 0 and 1
    "keeps": 0.6,                  # the least that anybody keeps their word; the most is always
    "matters": 6000,               # ordinary matters they have shared
    "other_knows": 0.5,            # in "unsure": how often the other knows after all
    "tries": 0.05,                 # how often somebody does just anything
    "recent": 0.005,               # how much the last time counts
    "labels": 1,                   # 0: neither can tell which of these it is
}


def train(params, seeds, state):
    """Each pair learns together, by itself."""
    return state


def steps_in(worth, sees):
    """How often he deals with it, over all efforts from 0 to 1, if he expects the other to do so that often."""
    return min(1.0, worth * (1 - sees))


def ordinary(seed, n):
    """Who the two are, and what each has come to expect of the other."""
    draw = random.Random(f"who-takes-it/{seed}")
    worth = [n["least"] + (n["most"] - n["least"]) * draw.random() for _ in range(2)]
    keeps = [n["keeps"] + (1 - n["keeps"]) * draw.random() for _ in range(2)]
    sees = [dict.fromkeys(STEPS, 0.5) for _ in range(2)]

    def acts(i, step):
        if draw.random() < n["tries"]:
            return draw.random() < 0.5
        return draw.random() < worth[i] * (1 - sees[i][step])

    def learn(i, step, came):
        sees[i][step] += n["recent"] * (came - sees[i][step])

    for _ in range(n["matters"]):
        a = draw.random() < 0.5   # who is the one, and who the other
        b = 1 - a
        kind = draw.choice(("alone", "unsure", "one_ahead", "two_ahead", "both", "aloud"))
        if kind == "aloud":
            does = acts(a, "first")
            step = "said" if does else "unsaid"
            does_too = acts(b, step)
            if not does:   # only then does he see what the other does with his silence
                learn(a, "first", does_too)
            learn(b, step, does and draw.random() < keeps[a])
            continue
        if kind == "alone" or (kind == "unsure" and draw.random() >= n["other_knows"]):
            learn(a, "alone" if kind == "alone" else name("unsure", n, draw), False)
            continue
        # "unsure": the other is either as unsure, or one step ahead
        mine, theirs = {"unsure": ("unsure", "they_know"), "one_ahead": ("unsure", "they_know"),
                        "two_ahead": ("they_know", "they_see"), "both": ("both", "both")}[kind]
        mine, theirs = name(mine, n, draw), name(theirs, n, draw)
        he, they = acts(a, mine), acts(b, theirs)
        learn(a, mine, they)
        learn(b, theirs, he)
    return worth, keeps, sees


def name(step, n, draw):
    return step if n["labels"] else draw.choice(("unsure", "they_know", "they_see", "both"))


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    worth, keeps, sees = ordinary(seed, n)
    does = [{step: steps_in(worth[i], 0.0 if step == "alone" else sees[i][step]) for step in STEPS} for i in range(2)]
    out = {f"does_{step}": 50.0 * (does[0][step] + does[1][step]) for step in STEPS}

    def nobody(mine, theirs):
        """Over both ways round: how often neither does, and how often both do."""
        ways = [(does[i][mine], does[1 - i][theirs]) for i in range(2)]
        return 50 * sum((1 - p) * (1 - q) for p, q in ways), 50 * sum(p * q for p, q in ways)

    out["open_alone"] = 100.0 - out["does_alone"]
    for label, mine, theirs in (("both", "both", "both"), ("one_ahead", "unsure", "they_know"), ("two_ahead", "they_know", "they_see")):
        out[f"open_{label}"], out[f"twice_{label}"] = nobody(mine, theirs)
    out["open_mistaken"] = 100.0 - out["does_both"]
    out["open_aloud"], out["twice_aloud"], out["open_word_broken"], out["word"] = 0.0, 0.0, 0.0, 0.0
    for i in range(2):
        first, other = does[i]["first"], does[1 - i]
        out["open_aloud"] += 50 * (first * (1 - keeps[i]) * (1 - other["said"]) + (1 - first) * (1 - other["unsaid"]))
        out["twice_aloud"] += 50 * first * keeps[i] * other["said"]
        out["open_word_broken"] += 50 * (1 - other["said"])
        out["word"] += 50 * keeps[i]
    out["down"] = out["does_unsure"] - out["does_they_know"]
    out["up"] = out["does_they_see"] - out["does_they_know"]
    out["down_again"] = out["does_they_see"] - out["does_both"]
    out["two_beat_one"] = out["open_alone"] - out["open_both"]
    out["mistake_costs"] = out["open_mistaken"] - out["open_alone"]
    out["word_helps"] = out["open_both"] - out["open_aloud"]
    out["word_spares"] = out["twice_both"] - out["twice_aloud"]
    # How far each count is from what the other really does when both were told: 0 if they have settled.
    out["unsettled"] = 50 * sum(abs(sees[i]["both"] - does[1 - i]["both"]) for i in range(2))
    return out
