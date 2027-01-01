"""Round 52's world as a place to learn in: one day at a time, with the choices handed to whoever plays.

    start = begin(seed, state, n)          # everything up to the crash, worked out once and then reused
    world = World(start, n)                # 60 days from there, always with the same luck for the same seed
    while not world.over:
        world.step(players)                # players: {"johnny": f, "newscaster": f}; f(sees) -> what he does

A player gets only what the character could know that day, never the true state. Anybody without a player
follows round 52's rules, so World with no players is round 52 draw for draw (tests/test_world_env.py).

- Johnny decides each day whether to tell each person he meets, and he meets Marie every day.
- The Newscaster, once told, decides each day whether to air it.

"record" holds what happened on each day. What a character wants is not part of the world. It is chosen by
the round that trains them.
"""

import pickle
import random

from . import at_work, good_word, new_couples, round24, the_world
from .good_word import key
from .one_johnny import Home
from .one_world import CHOICES, DAYS, NUMBERS, PAST, WAIT, Lab
from .telling import PEOPLE
from .the_chain import ACTS, LINKS, gumbel

ASKERS = ("marie", "ilya", "newscaster", "agent")
CLOSE = ("marie", "ilya")  # the director's choice: they hear the whole truth, the others don't hear of Jacques
LUCK = ("marie_asks", "marie", "ilya_asks", "ilya", "newscaster_asks", "newscaster", "agent_asks", "agent",
        "armand_asks", "jacques_tells", "airs", "ilya_on", "newscaster_on", "mrx_on", "armand_on")


def draw(rng):
    return (rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in CHOICES}, gumbel(rng),
            [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])


def before(rng, evenings, n, learned):
    """The lab and the couple up to the crash, or None if it doesn't come about this way."""
    lab, home, night = Lab(n), Home(n, learned), 0
    for i in range(PAST + WAIT):
        crash = lab.finding(draw(rng))["crash"] and i >= PAST
        if evenings and i % 3 == 2:
            home.evening(evenings[night % len(evenings)])
            night += 1
        if crash:
            return lab, home, night
    return None


def begin(seed, state, n):
    """Everything up to the crash, and the luck of the 60 days after it, as bytes that can be kept."""
    n = dict(n)
    _, _, evenings = good_word.invitations(
        seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    evenings, learned = list(evenings), state["lessons"][key(["sensitivity", n["sensitivity"]])]
    cares, tries, found = n["cares"], 0, None
    while found is None:
        tries += 1
        rng = random.Random(f"one-world/{seed}/{tries}")
        n["cares"] = cares * 2 * rng.random()
        found = before(rng, evenings, n, learned)
    days = [(draw(rng), {pair: rng.random() < chance for pair, chance in the_world.MEETS.items()},
             {name: rng.random() for name in LUCK}) for _ in range(DAYS)]
    lab, home, night = found
    coming = [evenings[(night + i) % len(evenings)] for i in range(DAYS // 3)] if evenings else []
    return pickle.dumps((n["cares"], lab, home, coming, days), protocol=pickle.HIGHEST_PROTOCOL)


class World:
    def __init__(self, start, n=NUMBERS):
        cares, self.lab, self.home, self.coming, self.days = pickle.loads(start)
        self.n = {**n, "cares": cares}
        # From here on one set of numbers rules the lab, the couple and both men.
        for part in (self.lab, self.home, self.lab.johnny, self.lab.jacques):
            part.n = self.n
        self.johnny, self.jacques = self.lab.johnny, self.lab.jacques
        self.johnny.finds_out(self.n["share"])
        self.jacques.finds_out(0.0)
        self.blow = self.johnny.hurt
        self.knows = {"johnny": (0, None, None), "jacques": (0, None, None)}
        self.heard, self.reported, self.aired, self.rumour, self.acted = {}, {}, None, False, None
        self.day, self.record = 0, []
        self.nos, self.used = 0.0, 0.5  # Johnny's own running sense of Marie's no's, and of being used at work

    @property
    def over(self):
        return self.day >= len(self.days)

    def learns(self, who, teller, account):
        if who in self.knows:
            return
        self.knows[who] = (self.day, teller, account)
        if who == "marie":
            self.home.carried *= self.n["knowing"]
            self.home.is_told()
            if teller == "air":
                self.home.carried += self.n["sensitivity"] * at_work.SURE

    def johnny_sees(self, who, asks):
        """What Johnny knows when he is with somebody who hasn't been told. Not what Marie feels, only what she did."""
        return {
            "who": who,
            "day": self.day / len(self.days),
            "hurt": self.johnny.hurt,
            "asks": float(asks),
            "nos": self.nos,
            "used": self.used,
            "marie_told": float("marie" in self.knows and self.knows["marie"][1] == "johnny"),
            "aired": float(self.aired is not None),
        }

    def newscaster_sees(self):
        return {
            "day": self.day / len(self.days),
            "held": (self.day - self.knows["newscaster"][0]) / len(self.days),
            "rumour": float(self.rumour),
        }

    def step(self, players=None):
        players = players or {}
        n, home, johnny, knows = self.n, self.home, self.johnny, self.knows
        finding, met, luck = self.days[self.day]
        self.day += 1
        day, today = self.day, {"work": None, "evening": None, "told": [], "aired": False}

        if day % 7 not in (6, 0):
            today["work"] = self.lab.finding(finding)
            self.used += 0.2 * (today["work"]["used"] - self.used)
        if "marie" in knows and home.has_faith():
            johnny.hurt *= PEOPLE["marie"]["comfort"]
        if "ilya" in knows and knows["ilya"][1] == "johnny" and met["johnny", "ilya"]:
            johnny.hurt *= n["eases"]
        asks_tonight = False
        if self.coming and day % 3 == 0:
            commitment = max(0.0, 1 - johnny.hurt / n["his_limit"])
            got = today["evening"] = home.evening(self.coming[day // 3 - 1], commitment)
            self.nos += 0.3 * ((not got["yes"]) - self.nos)
            johnny.hurt = johnny.hurt * n["eases"] if got["shared"] else johnny.hurt + got["his_hurt"]
            asks_tonight = not home.has_faith()

        for who in ASKERS:
            if who in knows:
                continue
            here = asks_tonight if who == "marie" else met["johnny", who]
            chance = 1.0 if who == "newscaster" and self.rumour else n[f"{who}_asks"]
            asks = here and luck[f"{who}_asks"] < chance
            if "johnny" in players:
                if (here or who == "marie") and players["johnny"](self.johnny_sees(who, asks)):
                    self.learns(who, "johnny", ("johnny", who in CLOSE))
                    today["told"].append(who)
            elif here and luck[who] < n["opens"] / (1 + johnny.hurt) * (1.0 if asks else n["unasked"]):
                self.learns(who, "johnny", ("johnny", who in CLOSE))
                today["told"].append(who)
        if met["jacques", "armand"] and "armand" not in knows:
            tells = n["jacques_answers"] if luck["armand_asks"] < n["armand_asks"] else n["jacques_tells"]
            if luck["jacques_tells"] < tells:
                self.learns("armand", "jacques", ("jacques", self.jacques.guilty))
        if "armand" in knows and met["armand", "mrx"] and luck["armand_on"] < n["passes_on"]:
            self.learns("mrx", "armand", knows["armand"][2])
        for teller in ("ilya", "newscaster", "mrx"):
            if teller in knows and met[teller, "agent"] and luck[f"{teller}_on"] < n["passes_on"]:
                self.learns("agent", teller, knows[teller][2])
                self.heard[teller] = knows[teller][2]
        if "agent" in knows and knows["agent"][1] == "johnny":
            self.heard["johnny"] = knows["agent"][2]
        self.rumour = self.rumour or "mrx" in knows and met["mrx", "newscaster"]
        if self.heard and met["agent", "director"]:
            self.reported.update(self.heard)
            self.learns("director", "agent", next(iter(self.heard.values())))

        if self.aired is None and "newscaster" in knows:
            if "newscaster" in players:
                airs = players["newscaster"](self.newscaster_sees())
            else:
                airs = luck["airs"] < n["airs"] * (2 if self.rumour else 1)
            if airs:
                self.aired, today["aired"] = (day, knows["newscaster"][2]), True
                for who in the_world.CAST:
                    self.learns(who, "air", self.aired[1])
                n["blame"] *= n["scrutiny"]
                johnny.hurt += n["public_shame"] * self.blow
        origins = {account[0] for account in (*self.reported.values(), *([self.aired[1]] if self.aired else []))}
        if self.acted is None and len(origins) >= 2:
            self.acted = day
        today["hurt"] = johnny.hurt
        self.record.append(today)
        return today
