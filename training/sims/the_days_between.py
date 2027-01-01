"""The days between: he has found his signature, and everything goes on at once.

Rounds 89 to 93 were single scenes. Here they share one Johnny, one clock and one amount of harm that can still be
prevented. The design is GPT's of December 28, 2026. No day is fixed on which it all comes out, and nobody knows of an
end.

A week. Johnny has one block of time: try to end the harm that goes on ("repair"), find out why the warning was
missing ("ask_why"), or do something else ("withdraw"). Knowing why makes a repair work more often. A talk with Marie
takes no block: say nothing, say that there is something ("warn"), or tell her all. Then Marie decides, the harm may be
ended by somebody else ("review"), and somebody may ask him who else was involved.

Where the others come from. Marie is the one of he_tells_marie.py, with her own years with him: how likely she takes
the step, makes her own plan or finds out, is read off her choices there. Armand, the Newscaster and the families are
those of who_asks_for_a_name.py, with what each of them wants and what Johnny remembers of them. What repairing does to
his shame is taken from what_he_does.py, with what he learned from his small mistakes. One Johnny: the same person minds
other people's harm in all of it.

One ledger. Harm goes on every week until it ends, once, by whomever. So a repair that worked makes a name useless, and
one that failed can make him give a name that he would have kept. A name is given once; after that nobody asks again.

Four links tie the scenes together: knowing why makes repairs better ("why"), he brings along whether the harm has
ended when he is asked ("result"), and he expects that others may end it later ("review") and that he may be asked
("asked"). Three ways of living in the same world:

    separate     none of the four. When he is asked he goes by how often the harm still goes on by then
    continuing   "why" and "result": what has happened counts, and he plans his own next steps and Marie's. What others do
                 later comes as a surprise every time
    anticipating all four, the last two as often as he has seen it happen

All three are judged in the same world by what really follows. His forecasts come from counting (30 earlier weeks with
a review of this kind, his memories, his own tries). Whatever hasn't happened yet he never sees. Outside canon, and every
number is an assumption. Jacques is not in here.
"""

import itertools
import random

import numpy as np

from . import he_tells_marie as home
from . import what_he_does as shame
from . import who_asks_for_a_name as names

BLOCKS, TALKS = ("repair", "ask_why", "withdraw"), ("nothing", "warn", "tell")
ACTS = tuple(itertools.product(BLOCKS, TALKS))
UNAWARE, WARNED, TOLD, SECRET, OVER = range(5)   # Marie: SECRET, she has decided and doesn't know; OVER, decided and knows
SHAPE = (2, 2, 5, shame.SHAME)                   # harm ended, knows why, Marie, his shame
STATES = int(np.prod(SHAPE))
CASES = [dict(zip(("quiet", "means", "has"), c, strict=True)) for c in itertools.product((0, 1), repeat=3)]
ASKED = [(who, case) for who in names.WHO for case in CASES]
LINKS = ("why", "result", "review", "asked")
WAYS = {"separate": (), "continuing": ("why", "result"), "anticipating": LINKS,
        **{f"without_{link}": tuple(x for x in LINKS if x != link) for link in LINKS}}
HARM_GOES_ON = STATES // 2                       # the states before this one
OURS = {
    "harm": 0.5,          # what goes on hurting others, a week
    "works": 0.20,        # how often a repair works when he doesn't know why
    "works_why": 0.50,    # and when he does
    "finds_why": 0.35,
    "effort": 1.0, "effort_why": 0.5,
    "review_slow": 0.03, "review_fast": 0.40,   # how often somebody else ends the harm in a week
    "seen": 30,           # weeks with such a review that he has seen
    "asks": 0.25,         # how often somebody asks him in a week
    "warns": 0.1,         # what two sentences cost him of what it costs to tell it all
    "patience": 0.97,
    "undo": 0, "urgent": 0,   # Marie's step: can it be undone, is it about to pass
}
START = 3                                        # ended 0, why 0, unaware, the shame of what_he_does.py at its start
WEEKS = 12                                       # what is counted over the first weeks


def train(params, seeds, state):
    """Everybody comes with a past of their own."""
    return state


def index(ended, why, marie, level):
    return ((ended * SHAPE[1] + why) * SHAPE[2] + marie) * SHAPE[3] + level


def everybody(seed, n, fast):
    """One Johnny and the people around him: how it is, and how he takes it to be."""
    he, his = shame.johnny(seed, {**shame.OURS, "harm": n["harm"]})
    at_home, marie = home.years(seed, home.OURS)
    draw = random.Random(f"the-days-between/{seed}")
    wants = names.people(draw)
    he = {**{k: at_home[k] for k in ("love", "wants", "says", "keeps", "stirs")}, **he, "spares": 0.1 + 0.9 * draw.random(),
          "shifts": names.OURS["shifts"] * draw.random(), "telltale": names.OURS["telltale"] * draw.random()}
    review = n["review_fast" if fast else "review_slow"]
    counted = sum(draw.random() < review for _ in range(n["seen"]))
    tries = his["works"] / shame.OURS["works"]   # he takes himself to be as handy as his small mistakes showed
    fits = names.remembers(seed, wants, names.OURS)
    danger = names.OURS["danger"]
    truly, thinks = [], []
    for who, case in ASKED:
        full = {**dict.fromkeys(names.WHO, case["has"]), "open": 1, "quiet": case["quiet"], "means": case["means"]}
        shut = {**full, "open": 0}
        no, yes, late = (names.comes_of(who, named, c, wants, names.OURS) for named, c in ((0, full), (1, full), (1, shut)))
        truly.append((no[0] / danger, yes[0] / danger, yes[1], late[1]))
        seen, seen_shut = names.row(who, full, names.OURS), names.row(who, shut, names.OURS)
        a, b, c = seen @ fits[0], seen @ fits[1], seen_shut @ fits[1]
        thinks.append(np.clip((a[0] / danger, b[0] / danger, b[1], c[1]), 0, 1))
    truth = {"works": (n["works"], n["works_why"]), "eases": he["eases"], "grows": he["grows"], "review": review,
             "asked": np.array(truly), "marie": hers(marie, n["undo"], n["urgent"])}
    belief = {**truth, "works": tuple(min(tries * w, 0.95) for w in truth["works"]), "eases": his["eases"],
              "grows": his["grows"], "review": (counted + 1) / (n["seen"] + 2), "asked": np.array(thinks)}
    return he, truth, belief


def hers(marie, undo, urgent):
    """Marie's own choices, week by week, when she has heard nothing and when she knows that there is something."""
    m, chances = home.OURS, {}
    gone = m["gone_soon"] if urgent else m["gone_later"]
    for state, said, due in ((UNAWARE, "nothing", 0), (WARNED, "soon", m["later"])):
        belief = home.after(np.array(home.BEFORE[False]), said, marie)
        commit, alone, check, wait = home.chances(home.her_worth(belief, due, marie, undo, urgent, m), m["steady"])
        finds = check * m["check_works"]
        stays = wait + check - finds
        chances[state] = {"commit": commit, "alone": alone + stays * gone,
                          "finds": finds + stays * (1 - gone) * m["comes_out"], "checks": check}
    stands = home.step(undo, m)[2]
    return {**chances, "step": stands, "own": m["own"], "comes_out": m["comes_out"], "check_cost": m["check_cost"]}


def week(he, view, n):
    """For every state and choice: where it leads before anybody asks, and what the week is worth to him."""
    move, worth = np.zeros((len(ACTS), STATES, STATES)), np.zeros((len(ACTS), STATES))
    kinds = ("harm", "hers", "misled")
    facts = {kind: np.zeros((len(ACTS), STATES)) for kind in kinds}
    m, drift = view["marie"], {}
    for ended, why, marie, level in itertools.product(*map(range, SHAPE)):
        here, deep = index(ended, why, marie, level), level / (shame.SHAME - 1)
        for a, (block, talk) in enumerate(ACTS):
            now = marie
            speaks = 0.0
            if talk == "warn" and marie == UNAWARE:
                now, speaks = WARNED, n["warns"]
            if talk == "tell" and marie in (UNAWARE, WARNED, SECRET):
                now, speaks = (OVER if marie == SECRET else TOLD), 1.0
            faces = (block != "withdraw") or speaks == 1.0
            pays = (deep + he["faces"] * deep * faces + {"repair": n["effort"], "ask_why": n["effort_why"]}.get(block, 0.0)
                    + he["says"] * speaks + he["stirs"] * (speaks == 1.0) / (1 - home.OURS["fades"])
                    + he["keeps"] * (now in (UNAWARE, WARNED, SECRET)))
            harm = n["harm"] * (not ended)
            # Marie
            paths, good, steps, misled = [(now, 1.0)], 0.0, 0.0, 0.0
            if now in (UNAWARE, WARNED):
                c = m[now]
                good = c["commit"] * m["step"] + c["alone"] * m["own"] - c["checks"] * m["check_cost"]
                steps = misled = c["commit"]
                paths = [(SECRET, c["commit"] + c["alone"]), (TOLD, c["finds"]),
                         (now, 1 - c["commit"] - c["alone"] - c["finds"])]
            elif now == TOLD:
                good, paths = m["own"], [(OVER, 1.0)]
            elif now == SECRET:
                paths = [(OVER, m["comes_out"]), (SECRET, 1 - m["comes_out"])]
            worth[a, here] = -pays - he["others"] * harm + he["love"] * good + he["wants"] * steps
            facts["harm"][a, here], facts["hers"][a, here], facts["misled"][a, here] = harm, good, misled
            # his block
            if block == "repair" and not ended:
                p = view["works"][why]
                blocks = [(1, why, p, view["eases"], 0.0), (0, why, 1 - p, 0.0, view["grows"])]
            elif block == "ask_why" and not why:
                blocks = [(ended, 1, n["finds_why"], 0.0, 0.0), (ended, 0, 1 - n["finds_why"], 0.0, 0.0)]
            else:
                blocks = [(ended, why, 1.0, 0.0, 0.0)]
            for is_over, knows, p, ease, worse in blocks:
                if (level, ease, worse) not in drift:
                    drift[level, ease, worse] = list(shame.moods(level, ease, worse, shame.OURS["time"]))
                ends = 1.0 if is_over else view["review"]
                for (then, q), (over, r) in itertools.product(paths, ((1, ends), (0, 1 - ends))):
                    if p * q * r:
                        for next_level, u in drift[level, ease, worse]:
                            move[a, here, index(over, knows, then, next_level)] += p * q * r * u
    return move, worth, facts


def name_costs(he, exposed):
    """What it costs him to give a name that comes into the open that often."""
    return (he["spares"] * names.OURS["exposed"] - he["shifts"]) * exposed + he["telltale"]


def when_asked(he, asked, before, after, still=None):
    """Asked for a name: in which cases and states he gives it. "before" and "after": what the future is worth to him while
    nobody has the name, and once it is given. "still": how likely the harm goes on, if he doesn't bring along whether it does."""
    keep, give = before.reshape(2, -1), after.reshape(2, -1)
    no, yes, exposed, late = (asked[:, k][:, None] for k in range(4))
    opened = yes * give[1] + (1 - yes) * give[0] - no * keep[1] - (1 - no) * keep[0] - name_costs(he, exposed)
    shut = give[1] - keep[1] - name_costs(he, late)
    if still is not None:
        opened = shut = still * opened + (1 - still) * shut
    return np.concatenate([opened, shut], axis=1) > 0


def question(he, asked, chance, gives):
    """The question as a step from every state: nobody has the name yet, he may be asked, and he may give it."""
    half = HARM_GOES_ON
    no, yes, exposed, late = (asked[:, k][:, None] for k in range(4))
    on, over = gives[:, :half], gives[:, half:]
    kept, named = np.zeros((STATES, STATES)), np.zeros((STATES, STATES))
    s = np.arange(half)
    kept[s, s + half], kept[s, s] = (no * ~on).mean(axis=0), ((1 - no) * ~on).mean(axis=0)
    named[s, s + half], named[s, s] = (yes * on).mean(axis=0), ((1 - yes) * on).mean(axis=0)
    kept[s + half, s + half], named[s + half, s + half] = (~over).mean(axis=0), over.mean(axis=0)
    costs = np.concatenate([(on * name_costs(he, exposed)).mean(axis=0), (over * name_costs(he, late)).mean(axis=0)])
    shown = np.concatenate([(on * exposed).mean(axis=0), (over * late).mean(axis=0)])
    return (1 - chance) * np.eye(STATES) + chance * kept, chance * named, chance * costs, chance * shown


def best(move, worth, patience, asks):
    """The best choice in every state, by policy iteration. "asks" gives the question as a step, for what the future is
    worth: where it leads, and what comes of it at once."""
    rows, ahead = np.arange(STATES), np.zeros(STATES)
    for _ in range(100):
        stays, brings = asks(ahead)
        does = (worth + patience * move @ (stays @ ahead + brings)).argmax(axis=0)
        goes = patience * move[does, rows]
        new = np.linalg.solve(np.eye(STATES) - goes @ stays, worth[does, rows] + goes @ brings)
        done = np.abs(new - ahead).max() < 1e-9
        ahead = new
        if done:
            break
    return ahead, does


def plan(he, view, n, links, still=None):
    """What he does in every state, before and after he gave a name, and when he gives it."""
    own = {**view, "review": view["review"] if "review" in links else 0.0,
           "works": view["works"] if "why" in links else (view["works"][0],) * 2}
    move, worth, _ = week(he, own, n)
    nobody_asks = np.eye(STATES), np.zeros(STATES)
    after, does_after = best(move, worth, n["patience"], lambda ahead: nobody_asks)
    before, does = after, does_after
    if "asked" in links:
        def asks(ahead):
            kept, named, costs, _ = question(he, view["asked"], n["asks"], when_asked(he, view["asked"], ahead, after, still))
            return kept, named @ after - costs

        before, does = best(move, worth, n["patience"], asks)
    return (does, does_after), when_asked(he, view["asked"], before, after, still)


def decides(he, view, n, links):
    """As plan. Without the link "result" he goes by how often, in weeks like these, the harm still goes on."""
    if "result" in links:
        return plan(he, view, n, links)
    still, steps = 0.5, week(he, view, n)
    for _ in range(3):
        does, gives = plan(he, view, n, links, still)
        still = lives(he, view, n, does, gives, steps)["goes_on"]
    return plan(he, view, n, links, still)


def lives(he, truth, n, does, gives, steps=None, weeks=300):
    """What really follows, week by week. Exact: every road, each with its chance. "steps": week(he, truth, n), if at hand."""
    move, worth, facts = steps or week(he, truth, n)
    rows = np.arange(STATES)
    kept, named, costs, shown = question(he, truth["asked"], n["asks"], gives)
    where = [np.zeros(STATES), np.zeros(STATES)]   # nobody has the name, and once he gave it
    where[0][START] = 1.0
    t = dict.fromkeys(("his", "harm", "hers", "misled", "exposed", "named", "tries", "goes_on"), 0.0)
    asked = 0.0
    works_on_it = np.array([block != "withdraw" for block, _ in ACTS])
    for w in range(weeks):
        late, then = n["patience"] ** w, []
        for k in range(2):
            t["his"] += late * float(where[k] @ worth[does[k], rows])
            for kind in ("harm", "hers", "misled"):
                t[kind] += float(where[k] @ facts[kind][does[k], rows])
            if w < WEEKS:
                t["tries"] += float(where[k] @ works_on_it[does[k]])
            then.append(where[k] @ move[does[k], rows])
        t["his"] -= late * n["patience"] * float(then[0] @ costs)
        t["exposed"] += float(then[0] @ shown)
        t["named"] += float((then[0] @ named).sum())
        if w < WEEKS:
            asked += float(then[0].sum())
            t["goes_on"] += float(then[0][:HARM_GOES_ON].sum())
        where = [then[0] @ kept, then[1] + then[0] @ named]
    t["goes_on"] /= asked
    return t


def run(params, seed):
    n = {**OURS, **params.get("ours", {})}
    if params.get("dial"):
        n[params["dial"][0]] = params["dial"][1]
    out, does, lived = {}, {}, {}
    people = {fast: everybody(seed, n, fast) for fast in (0, 1)}
    for fast, kind in ((0, "slow"), (1, "fast")):
        he, truth, belief = people[fast]
        steps = week(he, truth, n)
        other = {**belief, "review": people[1 - fast][2]["review"]}   # the right number of reviews, of the wrong kind
        views = {**{way: (belief, links) for way, links in WAYS.items()}, "mistaken": (other, LINKS), "knowing": (truth, LINKS)}
        for way, (view, links) in views.items():
            choice, gives = decides(he, view, n, links)
            block, talk = ACTS[choice[0][START]]
            does[way, kind] = (block, talk)
            lived[way, kind] = lives(he, truth, n, choice, gives, steps)
            out[f"begins_{way}_{kind}"] = 100.0 * (block != "withdraw")
            out[f"speaks_{way}_{kind}"] = 100.0 * (talk != "nothing")
            for name, x in lived[way, kind].items():
                out[f"{name}_{way}_{kind}"] = x * (100 if name in ("named", "misled", "exposed") else 1)
            if way == "continuing" and kind == "slow":
                failed, worked = (100 * float(gives[:, index(ended, 0, TOLD, START)].mean()) for ended in (0, 1))
                out |= {"name_failed": failed, "name_worked": worked, "result_to_name": failed - worked}

    def both(way, name):
        return (lived[way, "slow"][name] + lived[way, "fast"][name]) / 2

    out["looks_back"] = both("continuing", "his") - both("separate", "his")
    out["looks_ahead"] = both("anticipating", "his") - both("continuing", "his")
    out["right_not_mistaken"] = both("anticipating", "his") - both("mistaken", "his")
    out["short_of_knowing"] = both("knowing", "his") - both("anticipating", "his")
    out["first_changes"] = 50.0 * sum(does["anticipating", k] != does["continuing", k] for k in ("slow", "fast"))
    for link in LINKS:
        out[f"worth_{link}"] = both("anticipating", "his") - both(f"without_{link}", "his")
    for kind in ("slow", "fast"):
        out[f"more_weeks_{kind}"] = (lived["anticipating", kind]["harm"] - lived["continuing", kind]["harm"]) / n["harm"]
        out[f"fewer_tries_{kind}"] = lived["continuing", kind]["tries"] - lived["anticipating", kind]["tries"]
    for way in ("continuing", "anticipating"):
        out[f"tomorrow_{way}"] = out[f"begins_{way}_slow"] - out[f"begins_{way}_fast"]
    return out
