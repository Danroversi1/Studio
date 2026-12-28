"""Johnny finds his signature under a line he never read. Does he learn anything, and is it the right thing?

Dan's choice of December 27, 2026: the agents dropped the warning and Johnny signed off. Weeks after the crash he finds
that in the log. GPT's design for this test (December 28) asks for matched histories with the same failure, and for four
fresh situations that tell a lesson about how he approves from distrust of one agent, or of all of them.

Nothing here says "guilt teaches". Two things are worked out, not given:

How much of it he counts as his. "could" is what he could have prevented, worked out from the history: had he acted
otherwise, how likely would the line have been stopped? "holds" is what others can hold him to: was it his signature?
Each Johnny lies somewhere between the two ("owns", drawn anew for each). A little he cares about any disaster.

    history      what the log shows                                          could       signature
    removed      he took the warning out himself                             1           his
    indicated    the summary showed that something had been left out         0.9         his
    unnoticed    the summary showed nothing (the story as it stands)         the chance  his
                                                                             that he would have opened it
    out_of_hand  it was changed after he had signed                          0           his
    another      the same as "unnoticed", under a colleague's signature      0           not his

What he thinks went wrong. A warning can be lost because of this agent, because summaries leave things out, or because
such work always does. He doesn't know which. He starts with his own leaning (drawn anew for each Johnny), and learns by
Bayes' rule from the disaster and from every warning he later traces from log to summary. In truth it is the summaries.
One disaster fits all three. If the log says that the summary had room for three concerns only, that points to the
summary ("reason").

Every week he picks what is worth most by what he believes: open the logs of half the heavy lines, have every log
compared with its summary, move the work to the other agent, hold heavy lines back. Each costs time. He looks no further
than this week, so he never tries something just to find out.

What he gets to see depends on the lab. "one": one agent, all by summary. "two": both agents. "mixed": both agents, and
a quarter of the lines come with the full log.

At the end he is asked about four fresh lines: same agent and a summary, other agent and a summary, same agent and the
full log, work that shares neither. Would he pay to have it compared? The right lesson says yes, yes, no, no.

The losses (12% of recorded warnings) and the misses (28.1%) come from the code review benchmark in who_read_it.py. The
rest is our assumption. Johnny's shame, what he tells whom and what it does to him are not in here. Outside canon.
"""

import random

import numpy as np

from .agent_lab import OURS as LAB
from .the_chain import WRONG_IF_SHAKY, gumbel

WEEKS = 40
LEVELS = np.array([0.0, 0.05, 0.12, 0.30])   # how often a cause loses a warning
CAUSES = ("same_agent", "other_agent", "summary", "everywhere")
GRID = np.stack(np.meshgrid(*[LEVELS] * 4, indexing="ij"), -1).reshape(-1, 4)
OURS = {
    "lines": 200, "heavy": 20,   # lines a week, and how many of them could kill
    "drops": 0.12,        # how often a summary loses a warning. The truth
    "misses": 0.281,      # how often the agent never saw it
    "loss": 10.0,         # what a wrong heavy line without a warning costs, when he counts all of it as his
    "anyone": 0.10,       # how much of a disaster he counts even if it has nothing to do with him
    "open_cost": 1.0,     # a week of opening half the heavy lines
    "compare_cost": 1.0,  # a week of comparing every log with its summary
    "hold_cost": 8.0,     # a week of holding the heavy lines back
    "move_cost": 0.5,     # moving the work to the other agent, spread over the weeks that follow
    "finds_lost": 0.9,    # how often opening the log shows him a warning that stands there
    "finds_missed": 0.5,  # and one that the agent never saw
    "compared": 0.9,      # how often the comparison catches a lost warning
    "held": 0.7,          # how much holding back prevents
    "noise": 0.2,
    "reason": False,      # does the log say why the warning was missing?
}
HISTORIES = ("removed", "indicated", "unnoticed", "out_of_hand", "another")


def train(params, seeds, state):
    """Each Johnny learns only from his own weeks."""
    return state


def could(history, n):
    """Had he done otherwise, how likely would the line have been stopped?"""
    if history == "unnoticed":
        return LAB["opens"] / n["lines"] * n["finds_lost"]
    return {"removed": 1.0, "indicated": n["finds_lost"]}.get(history, 0.0)


def rates(agent, summary):
    """How often a warning is lost on such a line, under every idea he could have of the causes."""
    kept = (1 - GRID[:, 3]) * (1 - GRID[:, 2] * summary)
    if agent is not None:
        kept = kept * (1 - GRID[:, agent])
    return 1 - kept


def leaning(rng):
    """How likely he takes each cause to be, before he knows anything. The two agents look alike to him."""
    draws = [rng.gammavariate(1, 1) for _ in range(3)]
    agent, summary, everywhere = (0.05 + 0.85 * d / sum(draws) for d in draws)
    prior = np.ones(len(GRID))
    for column, chance in enumerate((agent, agent, summary, everywhere)):
        prior *= np.where(GRID[:, column] == 0, 1 - chance, chance / (len(LEVELS) - 1))
    return prior / prior.sum()


def escapes(lost, opens, compares, holds, n):
    """Wrong heavy lines without a warning in a week."""
    wrong = n["heavy"] * LAB_SHAKY * WRONG_IF_SHAKY
    left = (1 - n["misses"]) * lost * (1 - n["compared"] * compares) * (1 - 0.5 * opens * n["finds_lost"])
    left = left + n["misses"] * (1 - 0.5 * opens * n["finds_missed"])
    return wrong * left * (1 - n["held"] * holds)


LAB_SHAKY = 0.30


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    history, lab = params["history"], params["lab"]
    rng = random.Random(f"what-he-signed/{seed}")
    owns, belief = rng.random(), leaning(rng)
    owns = n.get("owns", owns)
    his = 0.0 if history == "another" else owns + (1 - owns) * could(history, n)
    counts = n["anyone"] + (1 - n["anyone"]) * his
    if history in ("indicated", "unnoticed", "another"):
        belief = belief * rates(0, 1)
        if n["reason"]:
            # A log that names the limit is likely if the summary is a cause, and unlikely otherwise.
            belief = belief * np.where(GRID[:, 2] > 0, 0.8, 0.1)
        belief = belief / belief.sum()

    def asked(agent, summary):
        """Would he pay to have such lines compared, by what he believes now?"""
        lost = float(belief @ rates(agent, summary))
        saved = escapes(lost, 0, 0, 0, n) - escapes(lost, 0, 1, 0, n)
        return float(counts * n["loss"] * saved > n["compare_cost"])

    full = 0.25 if lab == "mixed" else 0.0
    week_rng, t = random.Random(f"what-he-signed/{seed}/weeks"), dict.fromkeys(
        ("escaped", "opens", "compares", "moved", "holds", "traced"), 0.0)
    team = 0
    first = [asked(*line) for line in ((0, 1), (1, 1), (0, 0), (None, 0))]
    for _ in range(WEEKS):
        kinds = {}
        options = {}
        for move in (0, 1):
            who = 1 - team if move else team
            shares = {(who, 1): 1.0 - full, (who, 0): full} if lab == "one" else {
                (a, s): 0.5 * (1.0 - full if s else full) for a in (0, 1) for s in (0, 1)}
            if lab != "one" and move:
                continue
            kinds[move] = {kind: share for kind, share in shares.items() if share}
            lost = sum(share * float(belief @ rates(*kind)) for kind, share in kinds[move].items())
            for opens in (0, 1):
                for compares in (0, 1):
                    for holds in (0, 1):
                        options[move, opens, compares, holds] = (
                            -counts * n["loss"] * escapes(lost, opens, compares, holds, n) - move * n["move_cost"]
                            - opens * n["open_cost"] - compares * n["compare_cost"] - holds * n["hold_cost"])
        shocks = {option: gumbel(week_rng) for option in sorted((m, o, c, h) for m in (0, 1) for o in (0, 1)
                                                                for c in (0, 1) for h in (0, 1))}
        move, opens, compares, holds = max(options, key=lambda o: options[o] + n["noise"] * shocks[o])
        if move:
            team = 1 - team
        for (agent, summary), share in kinds[move].items():
            true = n["drops"] * summary
            t["escaped"] += share * escapes(true, opens, compares, holds, n)
            # What he traces from log to summary: recorded warnings among the lines he opens or has compared.
            seen = n["lines"] * share if compares else 0.5 * n["heavy"] * share * opens
            traced = sum(week_rng.random() < LAB_SHAKY * (1 - n["misses"]) for _ in range(round(seen)))
            found = sum(week_rng.random() < true for _ in range(traced))
            t["traced"] += traced
            rate = np.clip(rates(agent, summary), 1e-6, 1 - 1e-6)
            belief = belief * np.exp(found * np.log(rate) + (traced - found) * np.log(1 - rate))
            belief = belief / belief.sum()
        for name, value in (("opens", opens), ("compares", compares), ("moved", move), ("holds", holds)):
            t[name] += value
    last = [asked(*line) for line in ((0, 1), (1, 1), (0, 0), (None, 0))]

    def right(answers):
        return float(answers == [1.0, 1.0, 0.0, 0.0])

    return {
        "escaped": t["escaped"] / WEEKS, "counts": counts, "could": could(history, n), "owns": owns,
        "opens": 100 * t["opens"] / WEEKS, "compares": 100 * t["compares"] / WEEKS, "holds": 100 * t["holds"] / WEEKS,
        "moved": t["moved"], "traced": t["traced"],
        **{f"{name}_{when}": 100 * value for when, answers in (("first", first), ("last", last))
           for name, value in zip(("same", "other_agent", "full_log", "unrelated"), answers, strict=True)},
        "right_first": 100 * right(first), "right_last": 100 * right(last),
        "too_far": 100 * float(last[2] + last[3] > 0), "nothing": 100 * float(sum(last) == 0),
        "thinks_summary": 100 * float(belief[GRID[:, 2] > 0].sum()),
        "thinks_agent": 100 * float(belief[GRID[:, 0] > 0].sum()),
        "thinks_everywhere": 100 * float(belief[GRID[:, 3] > 0].sum()),
    }
