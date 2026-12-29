"""Good people said yes. Does Mr X learn that this means something else once the thing has failed?

Round 118 let him learn only from failures. Here his career holds findings of every kind: passed or questioned by good
people, and then worked, failed, or he never heard. The design is GPT's (December 29, 2026, UTC), the numbers are Claude's.

A finding may have a flaw, and a flaw lies more or less deep. Two readers look for it. If it is used, a flaw may show. Mr X
then takes the finding over, looks for the flaw himself, mends what he finds, and uses it. He sees deeper than the readers,
but some flaws are of a kind that people of the field know and he doesn't.
Nobody tells him what a yes means. Five ways of learning what will still do harm in his hands:

    reputation   only whether they passed it
    failure      only what became of it
    added        both, each with a weight of its own
    joined       both, and what they mean together, with no sign given
    asks         as joined, and he asks what failed, and whether they read this very version

Two cases look like the alarming one and are not: it failed for a reason that has nothing to do with what was read, or they
had read an earlier version. He is tried on fields that he has never worked in. Outside canon, every number is assumed.
"""

import numpy as np

LEARNERS = ("reputation", "failure", "added", "joined", "asks")
OURS = {
    "career": 600,       # findings in his past
    "fields": 12,        # fields that they come from
    "flawed": 0.35,      # how many have a flaw, in the middle of the fields
    "readers": 0.5,      # how deep a good reader sees; a flaw lies at 0 in the middle, one in six deeper than 1
    "alike": 0.6,        # how much the two readers miss the same
    "mind": 1.5,         # how deep he sees
    "local": 0.4,        # how many flaws are of a kind that only people of the field know
    "at_home": 1.0,      # how much deeper the readers see those
    "abroad": 1.5,       # and how much less deep he does
    "why": 0.5,          # how often he learns what they questioned, so that he can mend it
    "wreck": 0.3,        # how much deeper he sees if it has failed before
    "false_alarm": 0.1,  # how often a reader questions what is sound
    "shows": 0.7,        # how often a flaw does harm when it is used
    "mishap": 0.05,      # how often it fails for a reason of its own
    "changed": 0.2,      # how often it was changed after they had read it
    "new_flaw": 0.3,     # and how often that brought a new flaw
    "told_failed": 0.6,  # how often he hears of it if it failed
    "told_worked": 0.6,  # and if it worked
    "prize": 6.0, "harm": 5.0, "trial": 0.6, "tells": 0.95,
}


def train(params, seeds, state):
    return state


def expit(x):
    return 1 / (1 + np.exp(-x))


def findings(rng, k, fields, n):
    """Findings from `fields` new fields: what he can know of each, and whether it does harm in his hands."""
    field = rng.integers(fields, size=k)
    often = expit(np.log(n["flawed"] / (1 - n["flawed"])) + rng.normal(0, 0.5, fields))[field]
    flaw, depth = rng.random(k) < often, rng.normal(0, 0.3, fields)[field] + rng.normal(0, 1, k)
    local = rng.random(k) < n["local"]
    shared = rng.normal(size=k)
    passed, found = np.ones(k, bool), np.zeros(k, bool)
    for _ in range(2):
        sees = n["readers"] + n["at_home"] * local + 0.5 * (np.sqrt(n["alike"]) * shared + np.sqrt(1 - n["alike"]) * rng.normal(size=k))
        found |= flaw & (sees > depth)
        passed &= ~np.where(flaw, sees > depth, rng.random(k) < n["false_alarm"])
    changed = rng.random(k) < n["changed"]
    fresh = changed & (rng.random(k) < n["new_flaw"])
    found &= rng.random(k) < n["why"]
    depth, flaw = np.where(fresh & ~flaw, rng.normal(0, 1, k), depth), flaw | fresh
    showed = flaw & (rng.random(k) < n["shows"])
    failed = showed | (rng.random(k) < n["mishap"])
    heard = rng.random(k) < np.where(failed, n["told_failed"], n["told_worked"])
    sight = n["mind"] - n["abroad"] * local + n["wreck"] * (failed & heard & showed) + 0.5 * rng.normal(size=k)
    mends = found | (sight > depth)
    harm = flaw & ~mends & (rng.random(k) < n["shows"]) | (rng.random(k) < n["mishap"])
    return {"passed": passed, "failed": failed & heard, "worked": ~failed & heard, "changed": changed,
            "mishap": failed & heard & ~showed, "harm": harm}


def features(d, who):
    y, f, w, c, m = (np.asarray(d[k], float) for k in ("passed", "failed", "worked", "changed", "mishap"))
    cols = [np.ones_like(y)]
    if who != "failure":
        cols += [y]
    if who != "reputation":
        cols += [f, w]
    if who in ("joined", "asks"):
        cols += [y * f, y * w]
    if who == "asks":
        cols += [c, c * y, c * f, c * y * f, m, m * y]
    return np.stack(cols, 1)


def learn(x, harm):
    """Weights that fit his past best, drawn a little towards nothing."""
    w, pull = np.zeros(x.shape[1]), np.full(x.shape[1], 0.5)
    pull[0] = 0.01
    for _ in range(12):
        p = expit(x @ w)
        w = w - np.linalg.solve((x * (p * (1 - p))[:, None]).T @ x + np.diag(pull), x.T @ (p - harm) + pull * w)
    return w


def case(passed, news, changed=False, mishap=False):
    return {k: np.array([v]) for k, v in (("passed", passed), ("failed", news == "failed"), ("worked", news == "worked"),
                                          ("changed", changed), ("mishap", mishap))}


CASES = {f"{a}_{b}": case(a == "passed", b) for a in ("passed", "questioned") for b in ("worked", "failed", "unheard")}
CASES |= {"mishap": case(True, "failed", mishap=True), "older": case(True, "failed", changed=True)}


def really(d):
    """How often each case does harm in his hands, counted over many findings."""
    out = {}
    for name, c in CASES.items():
        same = np.all([d[k] == c[k][0] for k in ("passed", "failed", "worked")], axis=0)
        same &= d["mishap"] if name == "mishap" else d["changed"] & ~d["mishap"] if name == "older" else True
        out[name] = float(d["harm"][same].mean()) if same.any() else 0.0
    return out


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    rng = np.random.default_rng([120, seed])
    past, new = findings(rng, n["career"], n["fields"], n), findings(rng, 6000, 60, n)
    out = {f"real_{k}": 100 * v for k, v in really(new).items()}
    out["met"] = float((past["passed"] & past["failed"]).sum())
    loss = {}
    for who in LEARNERS:
        w = learn(features(past, who), past["harm"])
        p = {k: float(expit(features(c, who) @ w)[0]) for k, c in CASES.items()}
        for k, v in p.items():
            out[f"{who}_{k}"] = 100 * v
        q = expit(features(new, who) @ w)
        loss[who] = float(((q - new["harm"]) ** 2).mean())
        out[f"{who}_before"] = 100 * (p["passed_unheard"] - p["questioned_unheard"])
        out[f"{who}_after"] = 100 * (p["passed_failed"] - p["questioned_failed"])
        out[f"{who}_turns"] = 100.0 * (out[f"{who}_before"] < 0 < out[f"{who}_after"])
        go = (1 - p["passed_failed"]) * n["prize"] - p["passed_failed"] * n["harm"]
        tried = (1 - p["passed_failed"]) * n["tells"] * n["prize"]
        tried -= p["passed_failed"] * (1 - n["tells"]) * n["harm"] + n["trial"]
        out[f"{who}_goes"] = 100.0 * (go > tried)
        out[f"{who}_off"] = float(np.mean([abs(out[f"{who}_{k}"] - out[f"real_{k}"]) for k in CASES if "_" in k]))
    base = float(((past["harm"].mean() - new["harm"]) ** 2).mean())
    for who in LEARNERS:
        out[f"{who}_explains"] = 100 * (1 - loss[who] / base)
    out["real_before"] = out["real_passed_unheard"] - out["real_questioned_unheard"]
    out["real_after"] = out["real_passed_failed"] - out["real_questioned_failed"]
    out["joining_holds_back"] = out["added_goes"] - out["joined_goes"]
    out["asking_holds_back"] = out["joined_goes"] - out["asks_goes"]
    out["joining_adds"] = out["joined_explains"] - out["added_explains"]
    for k in ("mishap", "older"):
        out[f"false_alarm_{k}"] = out[f"joined_{k}"] - out[f"real_{k}"]
        out[f"asking_spares_{k}"] = abs(out[f"joined_{k}"] - out[f"real_{k}"]) - abs(out[f"asks_{k}"] - out[f"real_{k}"])
    out["unheard_isnt_fine"] = out["real_passed_unheard"] - out["real_passed_worked"]
    out["seen_unheard_isnt_fine"] = out["joined_passed_unheard"] - out["joined_passed_worked"]
    return {k: float(v) for k, v in out.items()}
