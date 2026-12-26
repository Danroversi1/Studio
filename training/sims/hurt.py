"""Marie can be hurt, and faith is how much hurt she takes before she starts counting.

Built on round 33 (sims/good_word.py): Johnny sometimes gives his word, an honest Johnny keeps
it and a hollow one does not. New here, only for Marie:

- Hurt. When she said yes and he does not come, it costs her a wasted evening (WASTED) plus
  hurt = sensitivity x how sure she was that he would come. The more she trusted, the more it
  hurts. Nothing says that a broken word hurts more than an ordinary missed evening.
- She foresees it. Before she says yes she weighs the hurt she would feel if he did not come.
- Faith. While the hurt she carries is under her limit she takes him at his word. Above it she
  goes by her record of him. Each let-down adds its hurt. Each evening he keeps eases it.

limit 0 is a Marie who always counts. No limit is a Marie who always believes. "dial" changes
one number, and what her record is worth is then learned again.

Ideas behind it: feelings follow the gap between what we expected and what happened (Rutledge
et al. 2014, doi 10.1073/pnas.1407535111), and forgiving someone who makes no amends wears a
person down (Luchies et al. 2010, doi 10.1037/a0017838). The formulas and numbers are ours.
"""

from . import good_word, kept_offers, new_couples, round24
from .good_word import KINDS, features, fit, invitations, key, usual
from .kept_offers import FADE, logistic

NUMBERS = {
    **{k: v for k, v in good_word.NUMBERS.items() if k != "wait_costs_marie"},
    "sensitivity": 0.30,  # hurt when she was certain he would come. A let-down she half expected hurts half as much
    "eases": 0.70,  # how much of the hurt she carries is left after an evening he keeps
}
WASTED = kept_offers.WAITED[0]  # a wasted evening alone costs her what it costs Johnny
BELIEVES = good_word.NUMBERS["honest_keeps"]  # how sure she is while she has faith in his word


def numbers(dial):
    return {**NUMBERS, **({dial[0]: dial[1]} if dial else {})}


def says_yes(center, hope, n):
    letdown = WASTED - n["sensitivity"] * hope
    return logistic((hope * center + (1 - hope) * letdown - 0.10) / 0.20)


def live(rows, own, case, n, hope_for):
    """Yield each invitation as she meets it. hope_for sees the kind, her record and the hurt she carries."""
    record, carried = [0.0, 0.0, 0.0, 0.0], 0.0
    for row, gives, answer, turn_up in rows:
        kind = "word" if gives < n["gives_word"] else "plain"
        came = turn_up < (n["honest_keeps"] if case == "honest" and kind == "word" else own)
        hope = hope_for(kind, record, carried)
        yes = answer < says_yes(row["center"], hope, n)
        hurt = n["sensitivity"] * hope if yes and not came else 0.0
        yield row, kind, tuple(record), hope, yes, came, hurt, carried
        if yes:
            at = 2 if kind == "word" else 0
            record[at] = FADE * record[at] + came
            record[at + 1] = FADE * record[at + 1] + (not came)
            carried = carried * n["eases"] if came else carried + hurt


def counted(learned, kind, record):
    return logistic(sum(b * x for b, x in zip(learned[kind], features("separate", record))))


def train(params, seeds, state):
    """What her record is worth, from evenings accepted in the first couples by a Marie who has none."""
    weights = tuple(tuple(state[mode]) for mode in round24.MODES)
    dials = [None] + [[name, value] for name, values in params["dials"].items() for value in values]
    samples = {key(d): {kind: [] for kind in KINDS} for d in dials}
    for seed in seeds:
        who, draw, rows = invitations(seed, weights, new=False)
        for dial in dials:
            n = numbers(dial)
            start = {"plain": n["usually_keeps"],
                     "word": n["honest_share"] * n["honest_keeps"] + (1 - n["honest_share"]) * n["usually_keeps"]}
            case = "honest" if who < n["honest_share"] else "hollow"
            for _, kind, record, _, yes, came, _, _ in live(rows, usual(draw, n), case, n, lambda k, r, c: start[k]):
                if yes:
                    samples[key(dial)][kind].append((features("separate", record), came))
    return {**{mode: state[mode] for mode in round24.MODES},
            "lessons": {d: {kind: fit(rows) for kind, rows in kinds.items()} for d, kinds in samples.items()}}


def play(rows, own, case, n, limit, learned):
    def hope_for(kind, record, carried):
        if kind == "word" and (limit is None or carried < limit):
            return BELIEVES
        return counted(learned, kind, record)

    t = dict.fromkeys(("n", "yes", "value", "hurt", "words", "faith", "good", "kept"), 0.0)
    let_down = {kind: [0, 0.0] for kind in KINDS}
    for row, kind, _, hope, yes, came, hurt, carried in live(rows, own, case, n, hope_for):
        if not row["test"]:
            continue
        t["n"] += 1
        t["yes"] += yes
        t["value"] += (row["good"][1] if came else WASTED - hurt) if yes else -0.01
        t["hurt"] += hurt
        if kind == "word":
            t["words"] += 1
            t["faith"] += limit is None or carried < limit
        if yes and came:
            t["kept"] += 1
            t["good"] += row["good"][1]
        elif yes:
            let_down[kind][0] += 1
            let_down[kind][1] += hurt
    per = 100 / max(1, t["n"])
    each = {kind: 100 * total / max(1, times) for kind, (times, total) in let_down.items()}
    both = all(times for times, _ in let_down.values())
    times = sum(times for times, _ in let_down.values())
    return {
        "marie_value": per * t["value"],
        "yes": per * t["yes"],
        "let_downs": per * times,
        "hurt": per * t["hurt"],
        "hurt_each": 100 * t["hurt"] / max(1, times),
        "word_hurts_more": each["word"] - each["plain"] if both else 0.0,
        "good_evening": 100 * t["good"] / max(1, t["kept"]),
        "words_in_faith": 100 * t["faith"] / max(1, t["words"]),
    }


def run(params, seed):
    state, dial = params["state"], params.get("dial")
    n, learned = numbers(dial), state["lessons"][key(dial)]
    _, draw, rows = invitations(seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    own = usual(draw, n)
    cases = (params["case"],) if "case" in params else good_word.CASES
    share = {"honest": n["honest_share"], "hollow": 1 - n["honest_share"]}
    played = {case: play(rows, own, case, n, params["limit"], learned) for case in cases}
    if len(cases) == 1:
        return played[cases[0]]
    return {k: sum(share[case] * played[case][k] for case in cases) for k in played["honest"]}
