"""Marie has changed what she does, and Johnny doesn't know. What becomes of a neighbour's groceries?

A volunteer service has said that it will bring them. Often it does, sometimes nobody comes. Marie can take them over
herself, which costs her the evening, or rely on the service. Johnny can go too, which costs him his work. One is
enough. Each decides alone. The design is GPT's of December 28, 2026, the smallest one in which Marie has a mind of her own.

There were eighty earlier requests. Each of the two saw how about half of them went, not the same half. From that each
forms a view of the service, by the same way of learning as in round 111. Marie acted on hers every time, and Johnny saw
some of that. Then comes one more request.

What he saw of her is all that differs between these. What he knows of the service stays the same.

    old      he saw what she did in the first forty requests, nothing since
    recent   he saw some of what she did in the last forty as well
    reasons  he saw only the old, but asks himself how the service must look to her by now
    told     he knows exactly how likely she is to go (nobody does; the best that could be had)

    worse    the service lately fails more often than before
    better   it lately fails less often
    steady   it is as it was, half of the couples with a good one and half with a poor one

Nobody is given a direction: whether he takes her for too careful or too careless comes from what each has lived through.
She doesn't count on him. Two people stand for any two. Outside canon, and every number is assumed.
"""

import random

from sims import people_change

TRENDS = ("worse", "better", "steady")
VIEWS = ("old", "recent", "reasons", "told")
OURS = {
    "good": 0.4,                 # how often nobody comes, while the service is good
    "poor": 0.9,                 # and while it is poor
    "least": 0.6, "most": 1.0,   # what it is worth to either that the groceries arrive; an evening is worth 0 to 1
    "sees": 0.5,                 # how often each sees how a request went, and how often he sees what she did
    "learns": "fades",           # round 111: old times fade, at the rate that their own life taught them
    "changes": 0.02,             # round 111: how often people changed, among those they knew before
}
OLD, LATELY = 40, 40


def train(params, seeds, state):
    """Each of them learns within their own life."""
    return state


def expects(way, setting, seen, usual):
    """How likely they hold it to be next time. `usual` is what they would say of anybody, and stands for four times."""
    return people_change.forecasts(way, setting, (usual, usual), (0, 0), [*seen, False], 1.0)[-1]


def goes(worth, needed):
    """How likely they are to go: whenever the evening is worth less than what going would bring."""
    return min(1.0, max(0.0, worth * needed))


def fails(trend, half, n):
    """How often nobody comes, over the eighty earlier requests and the next one."""
    first, then = {"worse": ("good", "poor"), "better": ("poor", "good"),
                   "steady": (half, half)}[trend]
    return [n[first]] * OLD + [n[then]] * (LATELY + 1)


def history(luck, chances, n):
    """What really happened, once for both, and what each of them saw of it."""
    failed = [luck[f"service{i}"] < c for i, c in enumerate(chances[:-1])]
    hers, his = ([failed[i] if luck[f"{who}{i}"] < n["sees"] else None for i in range(OLD + LATELY)]
                 for who in ("marie", "johnny"))
    return failed, hers, his


def her_past(luck, hers, worth, way, setting, usual):
    """How likely she was to go each time, whether she did, and how likely she is to go now."""
    seen, chance, did = [], [], []
    for i in range(OLD + LATELY):
        chance.append(goes(worth, expects(way, setting, seen, usual)))
        did.append(luck[f"evening{i}"] < chance[-1])
        if hers[i] is not None:
            seen.append(hers[i])
    return did, goes(worth, expects(way, setting, seen, usual))


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    way = n["learns"]
    before = {**people_change.OURS, "changes": n["changes"]}
    set_m, set_j = (people_change.life(random.Random(f"she-has-changed/{who}/{seed}"), before)[way]
                    for who in ("marie", "johnny"))
    draw = random.Random(f"she-has-changed/couple/{seed}")
    worth_m, worth_j = (n["least"] + (n["most"] - n["least"]) * draw.random() for _ in range(2))
    luck = {f"{what}{i}": draw.random() for i in range(OLD + LATELY)
            for what in ("service", "marie", "johnny", "evening", "watches")}
    usual = (n["good"] + n["poor"]) / 2                       # of the service
    usual_her = usual * (n["least"] + n["most"]) / 2          # of anybody's going
    out, now = {}, {}
    for trend in TRENDS:
        rows = []
        for half in ("good", "poor") if trend == "steady" else (None,):
            chances = fails(trend, half, n)
            _, hers, his = history(luck, chances, n)
            did, q = her_past(luck, hers, worth_m, way, set_m, usual)
            now[trend] = q
            service = expects(way, set_j, [x for x in his if x is not None], usual)
            watched = [(i, did[i]) for i in range(OLD + LATELY) if luck[f"watches{i}"] < n["sees"]]
            old = [d for i, d in watched if i < OLD]
            # How much it seems to matter to her: how often she went, against how the service looked to him then.
            seen, looked = [], []
            for i in range(OLD):
                if luck[f"watches{i}"] < n["sees"]:
                    looked.append(expects(way, set_j, seen, usual))
                if his[i] is not None:
                    seen.append(his[i])
            matters = (sum(old) + 4 * usual_her) / (sum(looked) + 4 * usual)
            thinks = {"old": expects(way, set_j, old, usual_her),
                      "recent": expects(way, set_j, [d for _, d in watched], usual_her),
                      "reasons": goes(matters, service), "told": q}
            row = {"her": 100 * q}
            for view in VIEWS:
                b = thinks[view]
                p = goes(worth_j, service * (1 - b))
                left = chances[-1] * (1 - q) * (1 - p)
                row |= {f"off_{view}": 100 * (b - q) ** 2, f"tilt_{view}": 100 * (b - q), f"goes_{view}": 100 * p,
                        f"right_{view}": 100.0 * (abs(b - q) < 0.1),   # he has no misunderstanding worth the name
                        f"missed_{view}": 100 * left, f"both_{view}": 100 * q * p,
                        # What it is worth to each, less the evening given up.
                        f"hers_{view}": 100 * (worth_m * (1 - left) - q * q / 2),
                        f"his_{view}": 100 * (worth_j * (1 - left) - p * p / 2)}
            rows.append(row)
        for key in rows[0]:
            out[f"{trend}_{key}"] = sum(r[key] for r in rows) / len(rows)
    for view in VIEWS:
        out[f"off_{view}"] = sum(out[f"{t}_off_{view}"] for t in TRENDS) / 3
    out["her_past_moves_her"] = 100 * abs(now["worse"] - now["better"])
    out["failures_send_her"] = 100 * (now["worse"] - now["better"])
    for view in ("recent", "reasons"):
        out[f"understands_{view}"] = out["off_old"] - out[f"off_{view}"]
        out[f"fewer_both_{view}"] = out["worse_both_old"] - out[f"worse_both_{view}"]
        out[f"fewer_missed_{view}"] = out["better_missed_old"] - out[f"better_missed_{view}"]
        out[f"more_missed_{view}"] = out[f"worse_missed_{view}"] - out["worse_missed_old"]
    return out
