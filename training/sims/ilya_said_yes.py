"""Ilya read the page and honestly said that it looked right. After the crash, what does it change if Johnny tells him?

Dan's canon of December 28, 2026: nobody could have understood what stood on the page, and before he signed, Johnny showed it
to Ilya. Ilya goes on being asked for his opinion by other people, who decide for themselves. GPT attacked the first draft;
this is the smaller version that it asked for, with one moment at which Johnny can speak.

    silence   Ilya knows what everybody knows: a finding from Johnny's lab, and of which family
    partial   "I signed it. We didn't run the small trial." So it was one of Johnny's
    full      and "it was the page I showed you"

Three things can be true: it was an exception, this family of work has become hard to judge, or all of it has. In a family
that has become hard, somebody's yes means no more than nobody's. Ilya weighs the three by Bayes, by which page it can have
been. How strongly he takes such news is his own. Now and then he hears how somebody's work turned out, more often if it was
tried out small first, and he may find out by himself which page it was.

The accident isn't put in. Labs, pages and accidents are drawn, and only then the lives are kept in which it was a page that
Ilya had passed.

Johnny weighs what Ilya's advice will do to others, how much it will hurt Ilya, and his own shame. How Ilya takes things he
has learned from their past. In a third of the lives the two are alike, in a third they differ and he could see it, and in a
third Ilya is different only in what matters most, which Johnny never saw.

Nothing is taken off for telling or for silence as such. Outside canon but for the event itself, every number is assumed.
"""

import numpy as np

MESSAGES = ("silence", "partial", "full")
PASTS = ("alike", "differ", "unseen")
OURS = {
    "passed": 0.08,      # how often a page fails that he passed, as long as he can judge it
    "others": 0.16,      # and one that he didn't read
    "hard": 0.3,         # and any page of a family that has become hard to judge
    "exception": 0.8,    # what he believes after the news of the crash: nothing has changed
    "lab": 30,           # findings signed in the lab
    "requests": 100,     # how often others ask him afterwards
    "hears": 0.1,        # how often he hears how a finding turned out, and
    "hears_trial": 0.5,  # how a small trial did
    "finds_out": 0.01,   # how likely he is to find out which page it was, from one request to the next
    "harm": 5.0,         # what letting something harmful out costs; something good brings 1
    "tells": 0.95,       # how often a small trial tells the truth
    "listens": 1.0,      # how much the others make of what he says
    "episodes": 12,      # corrections that the two went through together
    "hurt": 4.0,         # what Ilya's pain counts to Johnny, at its worst
    "shame": 1.0,        # what it costs him on average to say that he signed
    "truth": None,       # look only at lives in which this is true (0 an exception, 1 this family, 2 all). Nobody knows it
    "past": None,        # look only at this kind of past
}
GRID = np.exp(np.linspace(-1.8, 1.8, 13))   # how strongly somebody takes such news; 1 is exactly by Bayes


def train(params, seeds, state):
    """Each Johnny learns from his own past with Ilya."""
    return state


def expit(x):
    return 1 / (1 + np.exp(-x))


def fails(n):
    """How often a page fails: by what is true (exception, this family, all), and by family. Passed by him, or not."""
    p, o, h = n["passed"], n["others"], n["hard"]
    return np.array([[p, p], [h, p], [h, h]]), np.array([[o, o], [h, o], [h, h]])


def life(rng, n):
    """Draw labs and accidents until it was a page that Ilya had passed. Says how many it took."""
    prior = np.array([n["exception"], (1 - n["exception"]) / 2, (1 - n["exception"]) / 2])
    mine, theirs = fails(n)
    for tries in range(1, 10000):
        truth = rng.choice(3, p=prior)
        read = rng.integers(0, 2, rng.integers(1, 5))
        johnny = len(read) + rng.integers(0, 9)
        rest = rng.integers(0, 2, n["lab"] - len(read))
        risk = np.concatenate([mine[truth][read], theirs[truth][rest]])
        page = rng.choice(len(risk), p=risk / risk.sum())
        if page < len(read) and n["truth"] in (None, truth):
            return truth, read, johnny, read[page], tries
    raise ValueError("no such life")


def news(read, johnny, family, n):
    """How likely each message is under each of the three truths, by which page it can have been."""
    mine, theirs = fails(n)
    everything = mine[:, read].sum(1) + (n["lab"] - len(read)) * theirs.mean(1)
    known = mine[:, family] * (read == family).sum()
    could = {"silence": known + (n["lab"] - len(read)) * theirs[:, family] / 2,
             "partial": known + (johnny - len(read)) * theirs[:, family] / 2, "full": mine[:, family]}
    return {m: x / everything for m, x in could.items()}, known[0] / could["partial"][0]


def asks(rng, count, truth, n):
    """What the others bring him, what they think themselves, and what a trial costs them."""
    return {"family": rng.integers(0, 2, count), "looks": np.exp(rng.normal(-0.125, 0.5, count)), "truth": truth,
            "own": -1.7 + rng.normal(0, 0.8, count), "weight": np.minimum(1.0, n["listens"] * rng.uniform(0.2, 0.9, count)),
            "price": rng.uniform(0.2, 1.2, count), "luck": rng.random((count, 3))}


def risk(q, n, truth=None):
    """The risk of each page: under each of the three truths, or under one of them."""
    r = np.minimum(0.95, fails(n)[0][:, q["family"]] * q["looks"])
    return r if truth is None else r[truth]


def released(q, said, n):
    """What the others do once he has said how risky he finds it (None: not asked): 0 hold, 1 sign, 2 try."""
    p = expit(q["own"] if said is None else (1 - q["weight"]) * q["own"] + q["weight"] * np.log(said / (1 - said)))
    sign = 1 - p - n["harm"] * p
    tries = (1 - p) * n["tells"] - n["harm"] * p * (1 - n["tells"]) - q["price"]
    return np.argmax(np.stack([np.zeros_like(p), sign, tries]), 0)


def worth(q, does, r, n):
    """Harmful ones that get out, good ones that get out, and what it is worth, on average."""
    good = np.where(does == 1, 1.0, np.where(does == 2, n["tells"], 0.0)) * (1 - r)
    bad = np.where(does == 1, 1.0, np.where(does == 2, 1 - n["tells"], 0.0)) * r
    return bad, good, good - n["harm"] * bad - q["price"] * (does == 2)


def weigh(belief, likely, strength):
    b = belief * likely ** strength
    return b / b.sum()


def follow(q, start, extra, strength, when, n):
    """Ilya answers one request after the other, and learns from what he hears. Returns what he says to each."""
    b, all_risks, true = start.copy(), risk(q, n), risk(q, n, q["truth"])
    said = np.zeros(len(true))
    for i in range(len(true)):
        if i == when:
            b = weigh(b, extra, strength)
        said[i] = b @ all_risks[:, i]
        one = {k: x[i:i + 1] for k, x in q.items() if k != "truth"}
        does = released(one, said[i:i + 1], n)[0]
        if q["luck"][i, 0] < (0, n["hears"], n["hears_trial"])[does]:
            failed = q["luck"][i, 1] < true[i]
            b = weigh(b, all_risks[:, i] if failed else 1 - all_risks[:, i], strength)
    return said


def past_with(rng, strength, n):
    """Corrections they went through: how strong the news was, how much it took to move him, whether he changed his ways."""
    g, m = rng.uniform(0, 2, n["episodes"]), rng.uniform(0.2, 1.5, n["episodes"])
    changed = strength * g + rng.logistic(0, 0.2, n["episodes"]) > m
    like = expit((GRID[:, None] * g - m) / 0.2)
    b = np.exp(-np.log(GRID) ** 2 / (2 * 0.6 ** 2) + np.log(np.where(changed, like, 1 - like) + 1e-9).sum(1))
    return b / b.sum()


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = np.random.default_rng([116, seed])
    prior = np.array([n["exception"], (1 - n["exception"]) / 2, (1 - n["exception"]) / 2])
    truth, read, johnny, family, tries = life(rng, n)
    likely, guess = news(read, johnny, family, n)
    q = asks(rng, n["requests"], truth, n)
    r, careful = risk(q, n, truth), rng.uniform(0.1, 0.17)
    when = rng.geometric(n["finds_out"]) if n["finds_out"] else n["requests"] + 1
    out = {"tries_until_such_a_life": tries, "guesses_it_from_partial": 100 * guess, "exception": truth == 0,
           "finds_out_in_time": 100.0 * (when < n["requests"])}
    past = n["past"] or PASTS[seed % 3]
    alone = worth(q, released(q, None, n), r, n)
    out["harm_not_asked"], out["value_not_asked"] = 100 * alone[0].mean(), 100 * alone[2].mean()

    # What kind of person each of them is, and what Johnny could see of it.
    his = np.exp(rng.normal(0, 0.6)), rng.random()
    other = np.exp(rng.normal(0, 0.6)), rng.random()
    near = his[0] * np.exp(rng.normal(0, 0.15)), float(np.clip(his[1] + rng.normal(0, 0.1), 0, 1))
    strength, pain = near if past == "alike" else other
    shown = other if past == "differ" else near
    b_strength = past_with(rng, shown[0], n)
    b_pain = (0.5 / 0.083 + (shown[1] + rng.normal(0, 0.2, n["episodes"])).sum() / 0.04) / (1 / 0.083 + n["episodes"] / 0.04)

    # Stage one: each message in the same world, with the same requests and the same luck.
    words, said, value = {}, {}, {}
    for m in MESSAGES:
        start = weigh(prior, likely[m], strength)
        said[m] = follow(q, start, likely["full"] / likely[m], strength, when, n)
        words[m] = np.where(said[m] > careful, 1.0, -1.0)
        bad, good, v = worth(q, released(q, said[m], n), r, n)
        out[f"harm_{m}"], out[f"good_{m}"], value[m] = 100 * bad.mean(), 100 * good.mean(), 100 * v.mean()
        out[f"value_{m}"], out[f"says_try_{m}"] = value[m], 100 * (words[m] > 0).mean()
        out[f"believes_changed_{m}"] = 100 * (1 - start[0])
    # As worried as after the full truth, but about everything alike: he adds the same to every page.
    generic = np.clip(said["silence"] + (said["full"] - said["silence"]).mean(), 0.001, 0.95)
    bad, _, v = worth(q, released(q, generic, n), r, n)
    out["harm_generic"], out["value_generic"] = 100 * bad.mean(), 100 * v.mean()
    for m in ("silence", "partial"):
        out[f"full_moves_{m}"] = 100 * (words["full"] != words[m]).mean()
        out[f"full_spares_{m}"] = out[f"harm_{m}"] - out["harm_full"]
        out[f"full_brings_{m}"] = value["full"] - value[m]
    out["asking_brings"] = value["silence"] - out["value_not_asked"]
    out["full_over_generic"] = value["full"] - out["value_generic"]
    before = np.arange(len(r)) < when
    lost = before & (words["silence"] < 0) & (words["full"] > 0)
    out["yeses_he_would_take_back"], out["they_fail"] = float(lost.sum()), float((r * lost).sum())

    # What Johnny expects Ilya to do with the full truth, on the first requests, and how it turned out.
    draws = asks(rng, 400, truth, n)
    risks = risk(draws, n)
    tells = {m: np.array([weigh(prior, likely[m], g) @ risks for g in GRID]) for m in MESSAGES}
    did = weigh(prior, likely["full"], strength) @ risks > careful
    mine = weigh(prior, likely["full"], his[0]) @ risks > careful
    anybody = np.exp(-np.log(GRID) ** 2 / (2 * 0.6 ** 2))
    forecasts = {"learned": b_strength @ (tells["full"] > careful), "projects": mine.astype(float),
                 "general": anybody / anybody.sum() @ (tells["full"] > careful)}
    for k, p in forecasts.items():
        out[f"off_{k}"] = out[f"off_{k}_{past}"] = 100 * ((p - did) ** 2).mean()

    out["better_than_projecting"] = out["off_projects"] - out["off_learned"]

    # Stage two: what is best to say, by what he expects. He knows which page it was, and not what is true about the work.
    knows = weigh(prior, likely["full"], 1.0)
    shame = n["shame"] * 2 * rng.random()

    def others(numbers):
        """What it is worth to the others, per 100 requests, if Ilya says these numbers."""
        does = released(draws, numbers, n)
        return 100 * sum(k * worth(draws, does, risks[h], n)[2].mean() for h, k in enumerate(knows))

    def account(m, gain, hurts):
        """What a message is worth to him, if Ilya's advice is then worth `gain` and he is hurt that much."""
        return gain[m] - shame * (m != "silence") - n["hurt"] * hurts * (m == "full")

    really = {m: others(weigh(prior, likely[m], strength) @ risks) for m in MESSAGES}
    own = {m: others(weigh(prior, likely[m], his[0]) @ risks) for m in MESSAGES}
    learned = {m: float(b_strength @ np.array([others(x) for x in tells[m]])) for m in MESSAGES}
    views = {"learned": (learned, b_pain), "projects": (own, his[1]), "informed": (really, pain),
             "knows_what_he_does": (really, b_pain), "knows_how_it_hurts": (learned, pain)}
    chosen = {}
    for k, (gain, hurts) in views.items():
        chosen[k] = max(MESSAGES, key=lambda m, g=gain, h=hurts: account(m, g, h))
        out[f"gets_{k}"] = account(chosen[k], really, pain)
        for m in MESSAGES:
            out[f"{k}_says_{m}"] = 100.0 * (chosen[k] == m)
    for k in ("projects", "informed", "knows_what_he_does", "knows_how_it_hurts"):
        out[f"{k}_differs"] = out[f"{k}_differs_{past}"] = 100.0 * (chosen[k] != chosen["learned"])
        out[f"{k}_brings"] = out[f"{k}_brings_{past}"] = out[f"gets_{k}"] - out["gets_learned"]
    out["he_expects_full_brings"], out["full_really_brings"] = (x["full"] - x["silence"] for x in (learned, really))
    out[f"says_full_{past}"] = out["learned_says_full"]
    return {k: float(x) for k, x in out.items()}
