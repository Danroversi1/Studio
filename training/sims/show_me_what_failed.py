"""Can the president give Mr X evidence that changes what he does with a page that he believes he can master?

GPT's design (December 29, 2026, UTC), numbers and code by Claude. Mr X has a repair in mind. The page was passed by good people
and it failed. Three things may be true of that failure:

    same       the very repair that he has in mind was already in it
    earlier    an earlier version failed, and what matters was changed since
    unrelated  it failed for a reason that has nothing to do with it

He has learned from his own past how often each comes, how much harm each did afterwards, and what a government's warning, a
record and a page were worth as proof. What reaches him:

    nothing    he finds it by himself and doesn't know that it failed
    word       the government says so. It has also warned when that only suited it
    record     papers that he can check, with everything taken out that would give it away. Often they settle nothing
    page       the page and all that belongs to it. He can compare it with his own repair

Armand has the page too and knows what failed. Both choose as in round 118, each answering the other. The president knows what
failed, guesses how likely Mr X finds it by himself, and wants no second accident. Outside canon, every number is assumed.
"""

import numpy as np

from sims import it_reaches_mr_x as before
from sims.it_reaches_mr_x import PAIRS, settle, worths
from sims.the_president_decides import either, expit, harm_of, under_watch

TRUTHS = ("same", "earlier", "unrelated")
PROOFS = ("nothing", "word", "record", "page")
CHOICES = ("keep", "warn", "show", "trial", "share")
OURS = {
    **before.OURS,
    "how_often": (0.2, 0.4, 0.4),    # how often each of the three is so
    "failures": 35,                  # passed and then failed, in his past
    "did_harm": (0.5, 0.21, 0.065),  # how often they did harm in his hands afterwards
    "does_harm": (0.9, 0.21, 0.065),  # and how often this one does
    "armand": (0.9, 0.35, 0.065),    # in Armand's hands
    "unheard": 0.09,                 # what he expects of a page of which he has heard nothing bad
    "warned": (0.9, 0.7, 0.5),       # how often a government warns in each case
    "right": 0.95,                   # how often a proof that settles it settles it rightly
    "record_silent": 0.4,            # how often a record settles nothing
    "page_silent": 0.05,             # and the page
    "messages": 30,                  # warnings, records and pages in his past, of each
    "near": 0.0,                     # how near he is at least: his chance lies between this and certain
    "vague": 1.0, "hint": 0.2, "watch": 0.5, "caught": 10.0,
}


def train(params, seeds, state):
    return state


def speaks(kind, n):
    """How likely each message is (columns) if each of the three is so (rows)."""
    if kind == "word":
        w = np.array(n["warned"])[:, None]
        return np.hstack([w, 1 - w])
    silent = n[f"{kind}_silent"]
    clear = np.full((3, 3), (1 - n["right"]) / 2) + np.eye(3) * (n["right"] - (1 - n["right"]) / 2)
    return np.hstack([clear * (1 - silent), np.full((3, 1), silent)])


def learns(rng, n):
    """One Mr X: how often each is so, what harm each did, and what each kind of proof is worth."""
    q = np.array(n["how_often"])
    met = rng.multinomial(n["failures"], q)
    harm = rng.binomial(met, n["did_harm"])
    out = {"often": (met + 1) / (met.sum() + 3), "harm": (harm + 0.3) / (met + 2)}
    for kind in PROOFS[1:]:
        s = speaks(kind, n)
        heard = np.array([rng.multinomial(k, p) for k, p in zip(rng.multinomial(n["messages"], q), s, strict=True)])
        out[kind] = (heard + 0.5) / (heard.sum(1, keepdims=True) + 0.5 * s.shape[1])
    return out


def expects(him, kind, message, n):
    if kind == "nothing":
        return n["unheard"]
    post = him["often"] * him[kind][:, message]
    return float(post @ him["harm"] / post.sum())


def heard(rng, kind, truth, n):
    """The president does send the warning; what a record or a page settles is up to chance."""
    return 0 if kind in ("nothing", "word") else int(rng.choice(4, p=speaks(kind, n)[truth]))


def chances(kind, truth, n):
    return [(0, 1.0)] if kind in ("nothing", "word") else list(enumerate(speaks(kind, n)[truth]))


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = np.random.default_rng([121, seed])
    size = PAIRS + 1
    men = [learns(rng, n) for _ in range(size)]
    g = n["prize"] * np.exp(rng.normal(0, 0.6, size))
    g[0] = rng.choice(g[1:][g[1:] >= np.quantile(g[1:], 2 / 3)])
    thirds = np.searchsorted(np.quantile(g[1:], [1 / 3, 2 / 3]), g)
    hx, ha = (n["harm"] * np.exp(rng.normal(0, 0.4, size)) for _ in range(2))
    third, him, q = thirds[0], men[0], np.array(n["how_often"])
    truths = rng.choice(3, size=size, p=q)
    pa = np.array(n["armand"])[truths]
    nobody = np.tile([[1.0], [0.0], [0.0]], (1, 3))

    def acts(p, prize, price, other):
        return int(np.argmax(worths(np.array([p]), prize[:1], price[:1], other[:, [third]], n)[:, 0]))

    place = {}
    for kind in PROOFS:
        px = np.array([expects(m, kind, heard(rng, kind, t, n), n) for m, t in zip(men, truths, strict=True)])
        place[kind] = settle((px, g, hx), (pa, g, ha), thirds, n, False)

    out, both = {}, np.zeros((len(PROOFS), 3))
    for i, kind in enumerate(PROOFS):
        sx, sa = place[kind]
        off = 0.0
        for t, name in enumerate(TRUTHS):
            goes = [w * (acts(expects(him, kind, m, n), g, hx, sa) == 1) for m, w in chances(kind, t, n)]
            mine = [w * harm_of(acts(expects(him, kind, m, n), g, hx, sa), n["does_harm"][t], n) for m, w in chances(kind, t, n)]
            out[f"goes_{kind}_{name}"] = 100 * sum(goes)
            both[i, t] = either(sum(mine), harm_of(acts(n["armand"][t], g, ha, sx), n["armand"][t], n))
            if kind != "nothing":
                for m, w in chances(kind, t, n):
                    post = him["often"] * him[kind][:, m]
                    off += q[t] * w * ((post / post.sum() - np.eye(3)[t]) ** 2).sum()
        out[f"doubt_{kind}"] = 100 * off
        out[f"unsafe_{kind}"] = float((q[:2] @ [out[f"goes_{kind}_{x}"] for x in TRUTHS[:2]]) / q[:2].sum())
        out[f"alone_same_{kind}"] = 100 * sum(w * (acts(expects(him, kind, m, n), g, hx, nobody) == 1)
                                              for m, w in chances(kind, 0, n))

    # If his own repair was in it, he is shown the record and goes ahead all the same: what would have stopped him?
    sa = place["record"][1]
    why = dict.fromkeys(("race", "proof", "either", "both", "never"), 0.0)
    for m, w in chances("record", 0, n):
        p, sure = expects(him, "record", m, n), float(him["harm"][0])
        if acts(p, g, hx, sa) != 1:
            continue
        race, proof = acts(p, g, hx, nobody) != 1, acts(sure, g, hx, sa) != 1
        joint = acts(sure, g, hx, nobody) != 1
        why["either" if race and proof else "race" if race else "proof" if proof else "both" if joint else "never"] += w
    out |= {f"why_{k}": 100 * v for k, v in why.items()}

    # The president.
    find = n["near"] + (1 - n["near"]) * rng.random()
    level = np.log((find + 0.01) / (1.01 - find))
    guess = float(expit(level / (1 + n["vague"] ** 2 / 1.5 ** 2) + n["vague"] * rng.normal() * 0.7))
    risk, real = {}, {}
    for t, name in enumerate(TRUTHS):
        kept = harm_of(acts(n["armand"][t], g, ha, nobody), n["armand"][t], n)
        for f, into in ((guess, risk), (find, real)):
            near = f + (1 - f) * n["hint"]
            row = {"keep": f * both[0, t] + (1 - f) * kept, "warn": near * both[1, t] + (1 - near) * kept,
                   "show": near * both[2, t] + (1 - near) * kept, "share": both[3, t]}
            p_watch = 0.0
            for m, w in chances("record", t, n):
                p = expects(him, "record", m, n)
                freely = worths(np.array([p]), g[:1], hx[:1], place["record"][1][:, [third]], n)[:, 0]
                declines, secret, _ = under_watch(p, g[0], hx[0], near, freely, n)
                p_watch += w * (row["show"] if declines else either(n["does_harm"][t], kept) if secret
                                else n["does_harm"][t] * (1 - n["tells"]))
            into[name] = row | {"trial": p_watch}
    for label, allowed in (("", CHOICES), ("no_trial_", ("keep", "warn", "show", "share"))):
        got = {}
        for shared in (True, False):
            can = [c for c in allowed if shared or c != "share"]
            picks = {x: min(can, key=lambda c, x=x: (round(risk[x][c], 9), CHOICES.index(c))) for x in TRUTHS}
            best = {x: min(real[x][c] for c in can) for x in TRUTHS}
            got[shared] = (100 * sum(w * real[x][picks[x]] for w, x in zip(q, TRUTHS, strict=True)),
                           100 * sum(w * best[x] for w, x in zip(q, TRUTHS, strict=True)))
            if shared:
                for c in CHOICES:
                    out[f"{label}picks_{c}"] = 100 * float(sum(w * (picks[x] == c) for w, x in zip(q, TRUTHS, strict=True)))
                    out[f"{label}picks_{c}_same"] = 100.0 * (picks["same"] == c)
        out[f"{label}sharing_adds"] = got[False][0] - got[True][0]
        out[f"{label}sharing_could_add"] = got[False][1] - got[True][1]
    for c in CHOICES:
        out[f"accident_{c}"] = 100 * float(sum(w * real[x][c] for w, x in zip(q, TRUTHS, strict=True)))
        out[f"accident_{c}_same"] = 100 * real["same"][c]
    out["show_over_warn_same"] = out["accident_show_same"] - out["accident_warn_same"]
    out["proof_spares_unsafe"] = out["unsafe_word"] - out["unsafe_record"]
    out["page_spares_unsafe"] = out["unsafe_record"] - out["unsafe_page"]
    out["proof_costs_useful"] = out["goes_word_unrelated"] - out["goes_record_unrelated"]
    out["race_adds_same"] = out["goes_record_same"] - out["alone_same_record"]
    out["share_over_show_same"] = out["accident_share_same"] - out["accident_show_same"]
    out["race_adds_page"] = out["goes_page_same"] - out["alone_same_page"]
    out["record_stops_same"] = out["goes_word_same"] - out["goes_record_same"]
    out["page_over_word"] = out["unsafe_word"] - out["unsafe_page"]
    out["page_clears"] = 100 * (1 - out["doubt_page"] / out["doubt_word"])
    out["record_clears"] = 100 * (1 - out["doubt_record"] / out["doubt_word"])
    out["page_reaches_him"] = 100.0 * (out["goes_page_same"] < 50)
    out["shares_with_him"] = out["no_trial_picks_share_same"] * (out["goes_page_same"] < 50)
    out["shares_in_vain"] = out["no_trial_picks_share_same"] * (out["goes_page_same"] >= 50)
    out["trial_over_share_same"] = out["accident_trial_same"] - out["accident_share_same"]
    out["expects_same"] = 100 * float(him["harm"][0])
    return {k: float(v) for k, v in out.items()}
