"""Johnny has really changed. What does Marie's doubt do to him?

Halfway through the scored years Johnny commits to coming. Until now only Marie could be hurt.
Here he can be too, by the same rule as hers: when she says no, it hurts in proportion to how sure
he was of a yes. Evenings they share ease it. The hurt he carries eats into his commitment, and he
slides back towards how often he came before:

    he comes = before + (0.95 - before) x commitment,   commitment = 1 - hurt carried / his limit

- "steady" cannot be hurt. "personal" is hurt by every no. "knows_why" is hurt only when she would
  have said yes had she believed him, so not when the evening simply did not suit her.
- The past is "bad" (he came as often as he usually does) or "good" (he nearly always came).
- Marie "remembers", or gives him a "fresh" start: on the day he commits she lets go of her record
  and of the hurt she carries.

Nobody tells Marie he has committed. Only what happens afterwards is scored. Authored: NUMBERS,
and everything in sims/hurt.py. The idea that being doubted wears on the partner follows Murray et
al. 2003 (doi 10.1037/0022-3514.85.1.63). The formula is ours.
"""

from . import good_word, hurt, new_couples, round24
from .good_word import key, usual
from .kept_offers import FADE, WAITED

NUMBERS = {
    "sensitivity": 0.30,  # Marie's
    "limit": 0.50,  # Marie's
    "his_sensitivity": 0.30,
    "his_limit": 1.00,  # the hurt at which nothing is left of his commitment
}
COMMITTED = 0.95


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


def play(rows, own, n, johnny, past, marie, learned):
    world = {**hurt.NUMBERS, "sensitivity": n["sensitivity"]}
    tested = [i for i, row in enumerate(rows) if row[0]["test"]]
    turn = tested[len(tested) // 2] if tested else len(rows)
    record, carried, his_hurt, expects_yes = [0.0] * 4, 0.0, 0.0, 0.5
    t = dict.fromkeys(("n", "marie", "johnny", "yes", "commitment", "came", "faith"), 0.0)
    commitment = 1.0
    for i, (row, gives, answer, turn_up) in enumerate(rows):
        after = i >= turn
        if i == turn:
            his_hurt = 0.0
            if marie == "fresh":
                record, carried = [0.0] * 4, 0.0
        commitment = max(0.0, 1 - his_hurt / n["his_limit"])
        before = COMMITTED if past == "good" else own
        came = turn_up < (own + max(0.0, COMMITTED - own) * commitment if after else before)
        kind = "word" if gives < world["gives_word"] else "plain"
        faith = carried < n["limit"]
        hope = hurt.BELIEVES if faith and kind == "word" else hurt.counted(learned, kind, record)
        yes = answer < hurt.says_yes(row["center"], hope, world)
        pain = world["sensitivity"] * hope if yes and not came else 0.0
        if yes:
            at = 2 if kind == "word" else 0
            record[at] = FADE * record[at] + came
            record[at + 1] = FADE * record[at + 1] + (not came)
            carried = carried * world["eases"] if came else carried + pain
        if after:
            doubted = answer < hurt.says_yes(row["center"], hurt.BELIEVES, world)
            if yes and came:
                his_hurt *= world["eases"]
            elif not yes and (johnny == "personal" or johnny == "knows_why" and doubted):
                his_hurt += n["his_sensitivity"] * expects_yes
            his, hers = row["good"] if yes and came else (WAITED[0], hurt.WASTED - pain) if yes else (-0.01, -0.01)
            for name, add in (("n", 1), ("marie", hers), ("johnny", his), ("yes", yes),
                              ("commitment", commitment), ("came", came), ("faith", faith)):
                t[name] += add
        expects_yes = FADE * expects_yes + (1 - FADE) * yes
    per = 100 / max(1, t["n"])
    return {
        "marie_value": per * t["marie"],
        "johnny_value": per * t["johnny"],
        "yes": per * t["yes"],
        "commitment": per * t["commitment"],
        "would_come": per * t["came"],
        "has_faith": per * t["faith"],
        "ends_committed": 100.0 * (commitment >= 0.5),
    }


def run(params, seed):
    state = params["state"]
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    learned = state["lessons"][key(["sensitivity", n["sensitivity"]])]
    _, draw, rows = good_word.invitations(
        seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    own = usual(draw, hurt.NUMBERS)
    out = {past: play(rows, own, n, params["johnny"], past, params["marie"], learned) for past in ("bad", "good")}
    past = params["past"]
    # What a bad past costs, in the same couple on the same draws.
    return {**out[past], "past_costs_marie": out["good"]["marie_value"] - out["bad"]["marie_value"]}
