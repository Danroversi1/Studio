"""Does a good history buy patience? Marie's limit grows with the evenings Johnny has kept.

Built on round 34 (sims/hurt.py), where she takes his word until the hurt she carries reaches a
fixed limit. There, evenings he keeps ease a hurt she already has, but a long good run with nothing
to ease earns him nothing. Here it does:

    limit = her fixed limit + grows x evenings he has kept, as she remembers them

Her memory is the fading record of round 34, so it holds about ten evenings at most, and a run of
let-downs wears it down. "grows" 0 is round 34. A higher fixed limit is the comparison that shows
whether it is the history that matters or only more patience.
"""

from . import good_word, hurt, new_couples, round24
from .good_word import key, usual

NUMBERS = {"sensitivity": 0.30, "limit": 0.50, "grows": 0.05}


def train(params, seeds, state):
    """Marie's lessons come from round 34. Nothing new is learned."""
    return state


def play(rows, own, case, n, limit, grows, learned):
    world = {**hurt.NUMBERS, "sensitivity": n["sensitivity"]}

    def faith(record, carried):
        return carried < limit + grows * (record[0] + record[2])

    def hope_for(kind, record, carried):
        return hurt.BELIEVES if kind == "word" and faith(record, carried) else hurt.counted(learned, kind, record)

    t = dict.fromkeys(("n", "value", "faith", "hurt", "misses", "ended"), 0.0)
    before = None
    for row, _, record, _, yes, came, pain, carried in hurt.live(rows, own, case, world, hope_for):
        now = faith(record, carried)
        if before is not None:  # she had faith, and he let her down
            t["misses"] += 1
            t["ended"] += not now
        before = True if row["test"] and now and yes and not came else None
        if not row["test"]:
            continue
        t["n"] += 1
        t["faith"] += now
        t["hurt"] += pain
        t["value"] += (row["good"][1] if came else hurt.WASTED - pain) if yes else -0.01
    per = 100 / max(1, t["n"])
    return {"marie_value": per * t["value"], "has_faith": per * t["faith"], "hurt": per * t["hurt"],
            "let_down_ends_faith": 100 * t["ended"] / max(1, t["misses"])}


def run(params, seed):
    state = params["state"]
    n = {**NUMBERS, **({params["dial"][0]: params["dial"][1]} if params.get("dial") else {})}
    learned = state["lessons"][key(["sensitivity", n["sensitivity"]])]
    _, draw, rows = good_word.invitations(
        seed, tuple(tuple(state[mode]) for mode in round24.MODES), new=seed >= new_couples.FIRST)
    limit = params.get("limit", n["limit"])
    grows = n["grows"] if params["grows"] else 0.0
    # "keeps" replaces how often this Johnny usually comes, for couples with a known kind of history.
    own = params.get("keeps", usual(draw, hurt.NUMBERS))
    return play(rows, own, params["case"], n, limit, grows, learned)
