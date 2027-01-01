"""Does Johnny come to ask himself what Marie has seen, and not only what he would do with what he has seen himself?

In round 112 he took what matters to her and his own view of the service, and called that her view. That is how it would
look to her if she knew what he knows. Here he sometimes knows which notices about a delivery service reached her. He may
make use of that or not: he learns from her earlier choices what foretells them. The design is GPT's of December 28, 2026.

Every route has a good and a poor stretch. Each of the two saw some of the deliveries in one stretch, in the same or in
the other one. She goes herself if the evening is worth less to her than what going would bring, by what she has seen.
He saw what she did on earlier routes. Then comes a new one, and he says how likely she is to go.

    reasons      round 112: what it matters to her, times his own view of the service
    flexible     a curve fitted from his own view to what she did
    perspective  a line fitted from his own view, and from how what reached her differs from it
    scrambled    the same line, but the notices are those of another route
    follows      what it matters to her, times what reached her, whatever she did
    belief       a line fitted from what she really holds (nobody sees that; the best that could be had)

`flexible`, `perspective` and `scrambled` fit three numbers each.

    plain        she takes the notices as they are
    in_sight     the notices are mostly about what goes wrong. She knows, and gives them little weight. So it was on the
                 earlier routes too
    out_of_sight she has found that out only since, where he couldn't see it

That another person's notices could matter at all is given to him. Whether they do he has to learn. Two people stand for
any two. Outside canon, and every number is assumed.
"""

import random

from sims import people_change
from sims.she_has_changed import expects, goes

WAYS = ("reasons", "flexible", "perspective", "scrambled", "follows", "belief")
LIVES = ("plain", "in_sight", "out_of_sight")
# What he saw and what she saw: the good stretch (0) or the poor one (1).
SITUATIONS = {"both_good": (0, 0), "both_poor": (1, 1), "she_poor": (0, 1), "she_good": (1, 0)}
OURS = {
    "good": 0.4, "poor": 0.9,    # how often nobody comes, in the good and in the poor stretch
    "least": 0.6, "most": 1.0,   # what it is worth to either that the groceries arrive; an evening is worth 0 to 1
    "stretch": 20,               # deliveries in each stretch
    "sees": 0.5,                 # how often each hears of one
    "routes": 80,                # earlier routes on which he saw what she did
    "copied": 0.7,               # how often he knows which notices reached her there
    "apart": 0.5,                # how often the two saw different stretches
    "weight": 0.2,               # what is left of the notices for her once she knows that they exaggerate
}
RIDGE = 0.5   # a little pull to nothing, the same for every fitted number but the first


def train(params, seeds, state):
    """Each Johnny learns from his own earlier routes."""
    return state


def fit(rows, ys):
    """Least squares, with a little pull to nothing on all but the first number."""
    k = len(rows[0])
    a = [[sum(r[i] * r[j] for r in rows) + (RIDGE if i == j and i else 0.0) for j in range(k)] +
         [sum(r[i] * y for r, y in zip(rows, ys, strict=True))] for i in range(k)]
    for i in range(k):
        top = max(range(i, k), key=lambda r: abs(a[r][i]))
        a[i], a[top] = a[top], a[i]
        for r in range(k):
            if r != i:
                share = a[r][i] / a[i][i]
                a[r] = [x - share * y for x, y in zip(a[r], a[i], strict=True)]
    return [a[i][k] / a[i][i] for i in range(k)]


def says(numbers, row):
    return min(1.0, max(0.0, sum(x * y for x, y in zip(numbers, row, strict=True))))


def route(draw, where, rates, usual, n):
    """One route. What he makes of what he saw, what he makes of the notices that reached her, and what she makes of them."""
    record = [[draw.random() < n[kind] for _ in range(n["stretch"])] for kind in ("good", "poor")]
    his, hers = ([came for came in record[stretch] if draw.random() < n["sees"]] for stretch in where)
    return {"his": expects("fades", rates[0], his, usual) - usual,
            "reached": expects("fades", rates[0], hers, usual) - usual,
            "holds": expects("fades", rates[1], hers, usual) - usual}


def rows_for(way, r, reached):
    """What a fitted way looks at. `reached` is None if he doesn't know what reached her."""
    if way == "flexible":
        return [1.0, r["his"], r["his"] ** 2 * 4]
    if way == "belief":
        return [1.0, r["holds"]]
    return [1.0, r["his"], 0.0 if reached is None else reached - r["his"]]


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rates = [people_change.life(random.Random(f"what-she-saw/{who}/{seed}"), people_change.OURS)["fades"]
             for who in ("johnny", "marie")]
    usual = (n["good"] + n["poor"]) / 2
    share = {name: (n["apart"] if a != b else 1 - n["apart"]) / 2 for name, (a, b) in SITUATIONS.items()}
    out = {}
    for life in LIVES:
        # The same routes, evenings and notices in every life. Only what she makes of them differs.
        draw = random.Random(f"what-she-saw/life/{seed}")
        worth = n["least"] + (n["most"] - n["least"]) * draw.random()
        worth_j = n["least"] + (n["most"] - n["least"]) * draw.random()
        then = n["weight"] if life == "in_sight" else 1.0
        now = 1.0 if life == "plain" else n["weight"]
        past = []
        for _ in range(n["routes"]):
            r = route(draw, SITUATIONS[draw.choices(list(share), list(share.values()))[0]], rates, usual, n)
            r["holds"] *= then
            r["went"] = float(draw.random() < goes(worth, usual + r["holds"]))
            r["known"] = draw.random() < n["copied"]
            past.append(r)
        went = [r["went"] for r in past]
        order = [i for i, r in enumerate(past) if r["known"]]
        moved = dict(zip(order, order[1:] + order[:1], strict=True))
        numbers = {}
        for way in ("flexible", "perspective", "scrambled", "belief"):
            rows = [rows_for(way, r, None if not r["known"] else past[moved[i] if way == "scrambled" else i]["reached"])
                    for i, r in enumerate(past)]
            numbers[way] = fit(rows, went)
        anybody = (n["least"] + n["most"]) / 2
        matters = (sum(went) + 4 * anybody * usual) / (sum(usual + r["his"] for r in past) + 4 * usual)
        out[f"{life}_heeds_her_notices"] = numbers["perspective"][2]
        out[f"{life}_heeds_scrambled"] = numbers["scrambled"][2]
        for name, where in SITUATIONS.items():
            r = route(draw, where, rates, usual, n)
            other = route(draw, SITUATIONS[draw.choices(list(share), list(share.values()))[0]], rates, usual, n)
            r["holds"] *= now
            q = goes(worth, usual + r["holds"])
            thinks = {"reasons": goes(matters, usual + r["his"]), "follows": goes(matters, usual + r["reached"])}
            for way, fitted in numbers.items():
                thinks[way] = says(fitted, rows_for(way, r, (other if way == "scrambled" else r)["reached"]))
            for way, b in thinks.items():
                p = goes(worth_j, (usual + r["his"]) * (1 - b))
                left = usual * (1 - q) * (1 - p)
                here = {"off": 100 * (b - q) ** 2, "says": 100 * b, "missed": 100 * left, "both": 100 * q * p,
                        "hers": 100 * (worth * (1 - left) - q * q / 2), "his": 100 * (worth_j * (1 - left) - p * p / 2)}
                for what, x in here.items():
                    out[f"{life}_{name}_{what}_{way}"] = x
        for way in WAYS:
            for what in ("off", "missed", "both", "hers", "his"):
                out[f"{life}_{what}_{way}"] = sum(s * out[f"{life}_{name}_{what}_{way}"] for name, s in share.items())
    for way in WAYS:
        out[f"off_{way}"] = (out[f"plain_off_{way}"] + out[f"in_sight_off_{way}"]) / 2
    for way in ("reasons", "flexible", "scrambled", "follows"):
        out[f"better_than_{way}"] = out[f"off_{way}"] - out["off_perspective"]
    # At least half of what knowing her belief would bring, in each direction: above 0 if so.
    for name in ("she_poor", "she_good"):
        flexible, she = out[f"plain_{name}_off_flexible"], out[f"plain_{name}_off_belief"]
        out[f"half_{name}"] = flexible - out[f"plain_{name}_off_perspective"] - (flexible - she) / 2
        out[f"to_gain_{name}"] = flexible - she
    follows, flexible = out["in_sight_off_follows"], out["in_sight_off_flexible"]
    out["half_in_sight"] = follows - out["in_sight_off_perspective"] - (follows - flexible) / 2
    out["to_gain_in_sight"] = follows - flexible
    out["misled_out_of_sight"] = out["out_of_sight_off_perspective"] - out["out_of_sight_off_flexible"]
    out["learns_when_to_heed"] = out["plain_heeds_her_notices"] - out["in_sight_heeds_her_notices"]
    return out
