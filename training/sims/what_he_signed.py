"""Johnny finds his signature under a line he never read. Does he learn what went wrong, and does he act on it?

Dan's choice of December 27, 2026: the agents dropped the warning and Johnny signed off. Weeks after the crash he finds
that in the log. The design is GPT's of December 28, with its corrections after a first trial: what he knows, what he
would pay for and what he does are three things, and each is scored by itself.

How much of it he counts as his. "could" is what he could have prevented: had he taken the best way open to him then,
how likely would the line have been stopped? "holds" is whether the signature is his. Each Johnny lies somewhere between
the two ("owns", drawn anew for each). That is about the past. For the lines he signs from now on he has a duty whoever
signed that one ("duty"), and the past adds to it: weight = duty + (1 - duty) * past.

    history      what the log shows                                                could    signature
    removed      he took the warning out himself                                   1        his
    indicated    the summary showed that something had been left out               0.9      his
    unnoticed    the summary showed nothing (the story as it stands)               0.045    his
    out_of_hand  it was changed after he had signed                                0        his
    another      the same as "unnoticed", under a colleague's signature            0        not his

0.045 is opening 10 of 200 lines and seeing nine warnings in ten. Had he known which lines were heavy it would be 0.45,
and with a comparison of log and summary at hand 0.9 ("could" sets it).

What he thinks went wrong. A recorded warning can be lost because of this agent, because summaries leave things out, or
because such work always does. He starts with his own leaning (drawn anew for each Johnny) and learns by Bayes' rule
from the disaster and from every warning he later traces. Tracing shows him for certain if one was lost. Comparing as a
routine still lets one in ten through. In "cause" stands what is true: "summary", "agent" (the one who wrote the fatal
line) or "everywhere". If the log says why the warning was missing ("reason"), that points to the summary.

Every week he picks what is worth most by what he believes: open half the heavy lines, have all logs compared with what
was handed over, hold heavy lines back. He looks no further than this week and never tries something to find out.

What he gets to see depends on the lab. "one": one agent, all by summary. "two": two agents, all by summary. "mixed":
two agents, and a part of the lines ("full") comes with the full record. With "even" he traces the same ten lines a week
whatever he decides, so that labs can be compared on equal evidence.

At the end he meets four fresh batches: same agent by summary, other agent by summary, same agent with the full record,
and work that shares neither. For each: would he pay to have it compared? "knows" asks this as if all of it were his,
"right" with the weight he really gives it, against what he would do if he knew the truth. "regret" is what the
difference costs him.

That one way of working can't tell him which cause it was is arithmetic, not a finding. The losses (12% of recorded
warnings) and the misses (28.1%) come from the code review benchmark in who_read_it.py. The rest is our assumption. His
shame, whom he tells, whether anything can still be repaired: not in here. Agents are tools. Outside canon.
"""

import random

import numpy as np

from .the_chain import WRONG_IF_SHAKY, gumbel

WEEKS = 40
SHAKY = 0.30
LEVELS = np.array([0.0, 0.05, 0.12, 0.30])   # how often a cause loses a warning
GRID = np.stack(np.meshgrid(*[LEVELS] * 4, indexing="ij"), -1).reshape(-1, 4)   # agent, other agent, summary, all
FRESH = {"same": (0, 1), "other": (1, 1), "record": (0, 0), "unrelated": (None, 0)}
OURS = {
    "lines": 200, "heavy": 20,   # lines a week, and how many of them could kill
    "drops": 0.12,        # how often the true cause loses a warning
    "misses": 0.281,      # how often the agent never saw it
    "loss": 10.0,         # what a wrong heavy line without a warning costs, when he gives it full weight
    "duty": 0.10,         # the weight he gives any line that he signs from now on
    "open_cost": 1.0,     # a week of opening half the heavy lines
    "compare_cost": 1.0,  # a week of comparing every log with what was handed over
    "hold_cost": 8.0,     # a week of holding the heavy lines back
    "finds_lost": 0.9,    # how often opening the log shows him a warning that stands there
    "finds_missed": 0.5,  # and one that the agent never saw
    "compared": 0.9,      # how often the routine comparison catches a lost warning
    "held": 0.7,          # how much holding back prevents
    "full": 0.25,         # in the mixed lab, how much of the work comes with the full record
    "noise": 0.2,
    "could": 0.045,       # what he could have prevented when the summary showed nothing
    "cause": "summary",
    "reason": False,      # does the log say why the warning was missing?
    "even": False,        # does he trace the same ten lines a week whatever he decides?
}
HISTORIES = ("removed", "indicated", "unnoticed", "out_of_hand", "another")


def train(params, seeds, state):
    """Each Johnny learns only from his own weeks."""
    return state


def weight(history, owns, n):
    """What the past line is to him, and the weight it gives to the lines to come."""
    could = {"removed": 1.0, "indicated": n["finds_lost"], "unnoticed": n["could"]}.get(history, 0.0)
    past = owns * (history != "another") + (1 - owns) * could
    return past, n["duty"] + (1 - n["duty"]) * past


def rates(agent, summary):
    """How often a warning is lost on such a line, under every idea he could have of the causes."""
    kept = (1 - GRID[:, 3]) * (1 - GRID[:, 2] * summary)
    if agent is not None:
        kept = kept * (1 - GRID[:, agent])
    return 1 - kept


def truly(agent, summary, n):
    return n["drops"] * {"summary": summary, "agent": agent == 0, "everywhere": 1}[n["cause"]]


def leaning(rng):
    """How likely he takes each cause to be, before he knows anything. The two agents look alike to him."""
    draws = [rng.gammavariate(1, 1) for _ in range(3)]
    agent, summary, everywhere = (0.05 + 0.85 * d / sum(draws) for d in draws)
    prior = np.ones(len(GRID))
    for column, chance in enumerate((agent, agent, summary, everywhere)):
        prior *= np.where(GRID[:, column] == 0, 1 - chance, chance / (len(LEVELS) - 1))
    return prior / prior.sum()


def learns(belief, agent, summary, traced, lost):
    """Bayes' rule on warnings traced from the log to what was handed over."""
    rate = np.clip(rates(agent, summary), 1e-9, 1 - 1e-9)
    belief = belief * np.exp(lost * np.log(rate) + (traced - lost) * np.log(1 - rate))
    return belief / belief.sum()


def after_the_crash(belief, history, n):
    if history not in ("unnoticed", "indicated", "another"):
        return belief
    belief = learns(belief, 0, 1, 1, 1)
    if n["reason"]:
        # A log that names the limit is likely if the summary is a cause, and unlikely otherwise.
        belief = belief * np.where(GRID[:, 2] > 0, 0.8, 0.1)
    return belief / belief.sum()


def escapes(lost, opens, compares, holds, n):
    """Wrong heavy lines without a warning in a week."""
    left = (1 - n["misses"]) * lost * (1 - n["compared"] * compares) * (1 - 0.5 * opens * n["finds_lost"])
    left = left + n["misses"] * (1 - 0.5 * opens * n["finds_missed"])
    return n["heavy"] * SHAKY * WRONG_IF_SHAKY * left * (1 - n["held"] * holds)


def worth(lost, counts, n):
    """What paying for a comparison of a fresh batch gains him."""
    return counts * n["loss"] * (escapes(lost, 0, 0, 0, n) - escapes(lost, 0, 1, 0, n)) - n["compare_cost"]


def fresh(belief, counts, n):
    """His answers on the four batches, the answers he would give if he knew the truth, and what the difference costs."""
    his, best, regret = [], [], 0.0
    for agent, summary in FRESH.values():
        gain = worth(truly(agent, summary, n), counts, n)
        his.append(worth(float(belief @ rates(agent, summary)), counts, n) > 0)
        best.append(gain > 0)
        regret += max(gain, 0.0) - gain * his[-1]
    return his, best, regret


def week_of(seed, week, lab, n):
    """The week's lines, the same in every lab: is there a warning in the log, and is it lost? The first are heavy."""
    draw = random.Random(f"what-he-signed/{seed}/{week}/lines")
    lines = []
    for i in range(n["lines"]):
        recorded, lost, record = draw.random() < SHAKY * (1 - n["misses"]), draw.random(), draw.random()
        kind = (0 if lab == "one" else i % 2, 0 if lab == "mixed" and record < n["full"] else 1)
        lines.append((kind, recorded, lost < truly(*kind, n)))
    return lines


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    history, lab = params["history"], params["lab"]
    rng = random.Random(f"what-he-signed/{seed}")
    owns, belief = rng.random(), leaning(rng)
    past, counts = weight(history, owns, n)
    belief = after_the_crash(belief, history, n)
    full = n["full"] if lab == "mixed" else 0.0
    shares = {(a, s): (1.0 if lab == "one" else 0.5) * (full if s == 0 else 1 - full)
              for a in ((0,) if lab == "one" else (0, 1)) for s in (0, 1)}
    start = fresh(belief, counts, n)[2]
    t = dict.fromkeys(("escaped", "opens", "compares", "holds", "traced", "lost"), 0.0)
    for week in range(WEEKS):
        noise = random.Random(f"what-he-signed/{seed}/{week}/noise")
        expected = sum(share * float(belief @ rates(*kind)) for kind, share in shares.items())
        options = {(o, c, h): -counts * n["loss"] * escapes(expected, o, c, h, n) - o * n["open_cost"]
                   - c * n["compare_cost"] - h * n["hold_cost"] + n["noise"] * gumbel(noise)
                   for o in (0, 1) for c in (0, 1) for h in (0, 1)}
        opens, compares, holds = max(options, key=options.get)
        t["escaped"] += sum(share * escapes(truly(*kind, n), opens, compares, holds, n)
                            for kind, share in shares.items())
        looks = n["heavy"] // 2 if n["even"] or opens and not compares else n["lines"] * compares
        seen = {}
        for kind, recorded, lost in week_of(seed, week, lab, n)[:looks]:
            if recorded:
                traced, gone = seen.get(kind, (0, 0))
                seen[kind] = traced + 1, gone + lost
        for kind, (traced, gone) in sorted(seen.items()):
            belief = learns(belief, *kind, traced, gone)
            t["traced"] += traced
            t["lost"] += gone
        t["opens"], t["compares"], t["holds"] = t["opens"] + opens, t["compares"] + compares, t["holds"] + holds

    full_weight, truth, _ = fresh(belief, 1.0, n)
    his, best, regret = fresh(belief, counts, n)
    return {
        "knows": 100.0 * (full_weight == truth),
        "blames_summary": 100.0 * (full_weight == [True, True, False, False]),
        "blames_agent": 100.0 * (full_weight == [True, False, True, False]),
        "too_far": 100.0 * any(says and not true for says, true in zip(full_weight, truth, strict=True)),
        "right": 100.0 * (his == best), "pays_for_none": 100.0 * (not any(his)),
        "could_be_right": 100.0 * (best == truth),
        "regret_first": start, "regret": regret, "regret_saved": start - regret,
        "over_70": regret - 0.7 * start,   # at most 0 if he saved at least 30% of it
        "no_change": 100.0 * (t["opens"] + t["compares"] + t["holds"] == 0),
        "past": past, "counts": counts,
        "escaped": t["escaped"] / WEEKS, "traced": t["traced"], "found_lost": t["lost"],
        **{name: 100 * t[name] / WEEKS for name in ("opens", "compares", "holds")},
        **{f"thinks_{name}": 100 * float(belief @ rates(*line)) for name, line in FRESH.items()},
    }
