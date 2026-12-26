"""Trust at work: unlike Marie, a colleague can check. What does that do to both of them?

Four working relationships around Flight 608. A listener is handed one account after another by a
teller, who was wrong half the time and has just changed (right 95% of the time from here on).
For each account the listener can:

- rely on it: worth 1 if it is right. If it is wrong, it costs the pair's "wrong", plus hurt;
- check it first: costs "check", and is worth 1 if it turns out right;
- set it aside: worth nothing, and nobody learns whether it was right.

The rules from the couple's rounds carry over. Hurt = sensitivity x how sure the listener was.
While the hurt carried is under the limit, the listener takes the teller's word (95% sure). Above
it, they go by the teller's record: a fading count that starts at two right and two wrong. An
account that proves right eases the hurt they carry.

The teller can be hurt too. For one who takes it "personally", each check hurts in proportion to
how sure they were of being trusted, being relied on when right eases it, and the hurt they carry
eats into the change, as in round 38. For one who sees it as "the job", a check costs nothing.

Falk and Kosfeld 2006 (doi 10.1257/aer.96.5.1611) found that most people do less for someone who
controls them, and that those who mind it read it as distrust. The formula is ours.

This is a small simulator of our own, not the round 24 engine. PAIRS are our assumptions about
the four relationships, not canon, and nothing here is learned from other people's histories.
"""

import math
import random

from .kept_offers import FADE

PAIRS = {  # listener on teller
    "jacques_on_johnny": {"wrong": 2.0, "check": 0.50},  # a wrong estimate costs an evening, and checking is itself the work
    "armand_on_jacques": {"wrong": 4.0, "check": 0.15},  # a release rides on it, and he can have it checked
    "newscaster_on_johnny": {"wrong": 4.0, "check": 0.80},  # wrong on air, and hard to check from outside the lab
    "ilya_on_johnny": {"wrong": 1.0, "check": 0.15},  # little rides on it for him, and he can work it through
}
NUMBERS = {
    "sensitivity": 0.30,
    "limit": 0.50,
    "eases": 0.70,
    "his_sensitivity": 0.30,
    "his_limit": 1.00,
    "wrong_times": 1.0,  # multiplies the pair's own number
    "check_times": 1.0,
}
BEFORE, CHANGED, SURE = 0.50, 0.95, 0.95
PAST, AFTER = 30, 40  # accounts before the change, and after it. Only those after are scored
NOISE = 0.20


def train(params, seeds, state):
    """Nothing is learned from other pairs."""
    return state


def choose(hope, pair, n, can_check, gumbels):
    wrong = pair["wrong"] * n["wrong_times"] + n["sensitivity"] * hope
    worth = {"rely": hope - (1 - hope) * wrong, "aside": 0.0}
    if can_check:
        worth["check"] = hope - pair["check"] * n["check_times"]
    return max(worth, key=lambda act: worth[act] + NOISE * gumbels[act])


def play(rows, pair, n, can_check, teller):
    right, wrong, carried, his_hurt, expects = 2.0, 2.0, 0.0, 0.0, 0.5
    t = dict.fromkeys(("value", "used", "relied", "checked", "commitment", "right"), 0.0)
    for i, (truth, gumbels) in enumerate(rows):
        after = i >= PAST
        if i == PAST:
            his_hurt = 0.0
        commitment = max(0.0, 1 - his_hurt / n["his_limit"])
        good = truth < (BEFORE + (CHANGED - BEFORE) * commitment if after else BEFORE)
        hope = SURE if carried < n["limit"] else right / (right + wrong)
        act = choose(hope, pair, n, can_check, gumbels)
        value = 0.0
        if act == "rely":
            pain = 0.0 if good else n["sensitivity"] * hope
            value = 1.0 if good else -pair["wrong"] * n["wrong_times"] - pain
            carried += pain
        elif act == "check":
            value = good - pair["check"] * n["check_times"]
        if act != "aside":
            right, wrong = FADE * right + good, FADE * wrong + (not good)
            if good:
                carried *= n["eases"]
        if after:
            if teller == "personally":
                if act == "check":
                    his_hurt += n["his_sensitivity"] * expects
                elif act == "rely" and good:
                    his_hurt *= n["eases"]
            for name, add in (("value", value), ("used", act != "aside"), ("relied", act == "rely"),
                              ("checked", act == "check"), ("commitment", commitment), ("right", good)):
                t[name] += add
        expects = FADE * expects + (1 - FADE) * (act == "rely")
    return {k: 100 * v / AFTER for k, v in t.items()}


def run(params, seed):
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    rng = random.Random(f"at-work/{seed}")
    rows = [(rng.random(), {act: -math.log(-math.log(rng.random())) for act in ("rely", "aside", "check")})
            for _ in range(PAST + AFTER)]
    return play(rows, PAIRS[params["pair"]], n, params["can_check"], params["teller"])
