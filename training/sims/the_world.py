"""One world with one clock. Who learns that a warning was deleted, when, from whom, and in which version?

The first round in which everybody shares the same days. Flight 608 went down on day 0. Johnny and Jacques
know that Jacques asked and Johnny deleted the line. Nobody else does. For 60 days people meet, ask, tell,
and pass on what they heard, and nobody ever knows more than they saw or were told.

Every report carries where it first came from (Johnny or Jacques) and what it says. The whole truth has two
halves: Johnny deleted it, and Jacques asked him to. A teller can leave the second half out, and whoever
hears it from them can't put it back.

- Johnny carries the hurt of round 50. Asked, he opens up with chance "opens" / (1 + hurt), as in round
  48. Unasked, a fifth as often. He says that Jacques asked him with chance "names_jacques".
- Marie sees him nearly every day and asks more as the days pass. Once she knows, she eases him, unless
  it is too much for her.
- Ilya and the Newscaster meet him about once a week. The Newscaster nearly always asks.
- Jacques tells Armand of his own accord only rarely, and more readily when Armand asks. He says that he
  asked for it himself only if he has taken responsibility.
- The Newscaster, once told, decides day by day between the friend and the story ("airs"). On air,
  everybody hears it at once, in the Newscaster's version.

The secondary cast stands further away and has a lighter model: what reaches them, and one habit each.

- The Intelligence Agent gathers accounts from Johnny, Ilya, the Newscaster and Mr X, and reports all of
  them to the Director. If the Agent "traces", each report says where it first came from.
- The Director of Intelligence acts on two sources, and counts the broadcast as one. Without tracing,
  two copies of one account look like two sources.
- Mr X, who watches the industry, hears from Armand's side and from the air, and carries what he hears
  to the Agent, and rumours to the Newscaster. A rumour makes the Newscaster ask Johnny every day they meet, and shortens the struggle.

Who meets whom, how often, and every other number are our assumptions, not canon.
"""

import random

from . import at_work

DAYS = 60
CAST = ("johnny", "jacques", "marie", "ilya", "newscaster", "armand", "agent", "director", "mrx")
MEETS = {  # chance that two of them talk on a given day
    ("johnny", "marie"): 0.90,
    ("johnny", "ilya"): 0.15,
    ("johnny", "newscaster"): 0.15,
    ("johnny", "agent"): 0.05,
    ("jacques", "armand"): 0.50,
    ("ilya", "agent"): 0.05,
    ("newscaster", "agent"): 0.05,
    ("agent", "director"): 0.40,
    ("armand", "mrx"): 0.05,
    ("mrx", "newscaster"): 0.05,
    ("mrx", "agent"): 0.05,
}
NUMBERS = {
    "stakes": 30.0,
    "self_sensitivity": 0.30,
    "blame": 2.0,
    "time": 0.98,
    "opens": 0.50,
    "unasked": 0.20,
    "marie_asks": 0.01,  # her chance of asking grows by this much each day
    "marie_stays": 0.70,
    "comfort": 0.90,
    "ilya_asks": 0.30,
    "newscaster_asks": 0.80,
    "agent_asks": 0.50,
    "names_jacques": 0.50,
    "jacques_tells": 0.02,
    "jacques_answers": 0.30,
    "armand_asks": 0.10,
    "airs": 0.05,
    "passes_on": 0.20,  # Ilya, the Newscaster and Armand, to the Agent or Mr X
}


def train(params, seeds, state):
    """Nobody learns from other stories."""
    return state


def play(rng, n, arm):
    shares = arm.get("shares", (0.5, 0.0))
    hurt = shares[0] * n["self_sensitivity"] * at_work.SURE * n["stakes"] / n["blame"]
    truth = {"origin": None, "whole": True}
    knows = {"johnny": (0, "johnny", truth), "jacques": (0, "jacques", truth)}  # day, from whom, account
    heard, reported, acted, aired, eased, rumour = {}, {}, None, None, False, False

    def learns(who, day, teller, account):
        if who not in knows:
            knows[who] = (day, teller, account)

    for day in range(1, DAYS + 1):
        # The same number of draws every day, so that arms differ only where the story does.
        met = {pair: rng.random() < chance for pair, chance in MEETS.items()}
        luck = {name: rng.random() for name in (
            "marie_asks", "marie_opens", "marie_stays", "marie_names", "ilya_asks", "ilya_opens", "ilya_names",
            "newscaster_asks", "newscaster_opens", "newscaster_names", "agent_asks", "agent_opens", "agent_names",
            "armand_asks", "jacques_tells", "airs", "ilya_passes", "newscaster_passes", "armand_passes", "mrx_passes")}
        hurt *= n["time"] * (n["comfort"] if eased else 1.0)
        asks = {"marie": n["marie_asks"] * day, "ilya": n["ilya_asks"],
                "newscaster": 1.0 if rumour else n["newscaster_asks"], "agent": n["agent_asks"]}
        for who, chance in asks.items():
            if who in knows or not met["johnny", who]:
                continue
            opens = n["opens"] / (1 + hurt) * (1.0 if luck[f"{who}_asks"] < chance else n["unasked"])
            if who == "marie" and day == 1 and arm.get("tells_marie") or luck[f"{who}_opens"] < opens:
                learns(who, day, "johnny", {"origin": "johnny", "whole": luck[f"{who}_names"] < n["names_jacques"]})
                eased = eased or who == "marie" and luck["marie_stays"] < n["marie_stays"]
        if met["jacques", "armand"] and "armand" not in knows:
            tells = n["jacques_answers"] if luck["armand_asks"] < n["armand_asks"] else n["jacques_tells"]
            if luck["jacques_tells"] < tells:
                learns("armand", day, "jacques", {"origin": "jacques", "whole": shares[1] > 0})
        for teller in ("ilya", "newscaster", "mrx"):
            if teller in knows and met[teller, "agent"] and luck[f"{teller}_passes"] < n["passes_on"]:
                learns("agent", day, teller, knows[teller][2])
                heard[teller] = knows[teller][2]
        if "agent" in knows and knows["agent"][1] == "johnny":
            heard["johnny"] = knows["agent"][2]
        if "armand" in knows and met["armand", "mrx"] and luck["armand_passes"] < n["passes_on"]:
            learns("mrx", day, "armand", knows["armand"][2])
        if "mrx" in knows and met["mrx", "newscaster"]:
            rumour = True  # enough to ask, not enough to air
        if heard and met["agent", "director"]:
            reported.update(heard)
            learns("director", day, "agent", next(iter(heard.values())))
        if arm.get("airs", True) and aired is None and "newscaster" in knows and (
                luck["airs"] < n["airs"] * (2 if rumour else 1)):
            aired = (day, knows["newscaster"][2])
            for who in CAST:
                learns(who, day, "air", aired[1])
        origins = [account["origin"] for account in (*reported.values(), *([aired[1]] if aired else []))]
        if acted is None and len(set(origins) if arm.get("traces", True) else origins) >= 2:
            acted = (day, len(set(origins)) == 1)

    def day_of(who):
        return float(knows[who][0] if who in knows else DAYS)

    return {
        "marie_from_johnny": 100.0 * ("marie" in knows and knows["marie"][1] == "johnny"),
        "marie_from_air": 100.0 * ("marie" in knows and knows["marie"][1] == "air"),
        "marie_never": 100.0 * ("marie" not in knows),
        "marie_day": day_of("marie"),
        "aired": 100.0 * (aired is not None),
        "aired_half": 100.0 * (aired is not None and not aired[1]["whole"]),
        "armand_from_air": 100.0 * ("armand" in knows and knows["armand"][1] == "air"),
        "armand_from_jacques": 100.0 * ("armand" in knows and knows["armand"][1] == "jacques"),
        "rumour": 100.0 * rumour,
        "acted": 100.0 * (acted is not None),
        "acted_on_one_source": 100.0 * (acted is not None and acted[1]),
        "still_hurt": hurt,
    }


def run(params, seed):
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    return play(random.Random(f"the-world/{seed}"), n, params)
