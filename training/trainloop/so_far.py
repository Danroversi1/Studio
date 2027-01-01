"""Story So Far: what happened to somebody, in sentences that each point to the events they come from.

Nothing is made up here and no language model is asked. A sentence is a claim (what, about whom, from which day to which), the words for it,
and the numbers of the events it rests on. `check` works every claim out again from the events alone and compares words, numbers and events.
So it can't say why anybody did anything, only what was asked, answered, finished and left.
"""

WHAT = {"yes": "said yes", "no": "said no", "busy": "had no time"}
ENDS = {1: "finished", 2: "too late", 3: "dropped"}


def events(answers, ends, names):
    """`answers`: (day, who asks, whom, 'yes' | 'no' | 'busy'). `ends`: (day, who, 1 finished, 2 too late, 3 dropped). In order, numbered."""
    found = [{"day": int(d), "kind": "asked", "who": names[a], "whom": names[b], "answer": got} for d, a, b, got in answers]
    found += [{"day": int(d), "kind": "ended", "who": names[a], "how": ENDS[int(how)]} for d, a, how in ends]
    found.sort(key=lambda e: e["day"])                       # stable: within a day as they came
    return [{"id": j, **e} for j, e in enumerate(found)]


def _times(n):
    return {1: "once", 2: "twice"}.get(n, f"{n} times")


def _some(n):
    return "one thing" if n == 1 else f"{n} things"


def _asked(log, who, whom, start, stop):
    mine = [e for e in log if e["kind"] == "asked" and e["who"] == who and e["whom"] == whom and start <= e["day"] < stop]
    if not mine:
        return None
    parts = [f"{whom} {words} {_times(n)}" for key, words in WHAT.items() if (n := sum(e["answer"] == key for e in mine))]
    return f"{who} asked {whom} for help {_times(len(mine))}: {', '.join(parts)}.", mine


def _ended(log, who, whom, start, stop):
    mine = [e for e in log if e["kind"] == "ended" and e["who"] == who and start <= e["day"] < stop]
    if not mine:
        return None
    parts = [f"{_some(n)} {how}" for how in ENDS.values() if (n := sum(e["how"] == how for e in mine))]
    return f"Of what {who} had begun: {', '.join(parts)}.", mine


def _stopped(log, who, whom, start, stop):
    """Asked at least three times in the thirty days before, and not once since."""
    pair = [e for e in log if e["kind"] == "asked" and e["who"] == who and e["whom"] == whom and e["day"] < stop]
    before = [e for e in pair if start - 30 <= e["day"] < start]
    if len(before) < 3 or any(e["day"] >= start for e in pair):
        return None
    last = pair[-1]
    since = [e for e in log if e["kind"] == "asked" and e["who"] == who and last["day"] < e["day"] < stop]
    others = sorted({e["whom"] for e in since})
    instead = "; ".join(f"{o} {_times(sum(e['whom'] == o for e in since))}" for o in others)
    # Not having asked can mean that nothing was needed. So say what is known of that, and leave it open.
    rest = f"Since then {who} has asked {instead}." if since else f"{who} has asked nobody since, so perhaps nothing was needed."
    words = f"{who} hasn't asked {whom} since day {last['day']}, when {whom} {WHAT[last['answer']]}. " \
            f"In the {min(30, start)} days before day {start} it was {_times(len(before))}. {rest}"
    return words, before + since


def _in_a_row(log, who, whom, start, stop):
    """The latest answers, if they are at least three refusals in a row."""
    pair = [e for e in log if e["kind"] == "asked" and e["who"] == who and e["whom"] == whom and e["day"] < stop and e["answer"] != "busy"]
    run = []
    for e in reversed(pair):
        if e["answer"] != "no":
            break
        run.append(e)
    if len(run) < 3 or run[0]["day"] < start:
        return None
    return f"{whom} has said no to {who} {_times(len(run))} in a row.", run[::-1]


CLAIMS = {"asked": _asked, "ended": _ended, "stopped": _stopped, "in_a_row": _in_a_row}


def _told(log, claim, who, whom, start, stop):
    found = CLAIMS[claim](log, who, whom, start, stop)
    if found is None:
        return None
    words, rests_on = found
    return {"claim": claim, "who": who, "whom": whom, "from": start, "to": stop, "words": words, "events": [e["id"] for e in rests_on]}


def tell(log, who, names, start, stop):
    """All there is to say about somebody between two days, what others asked of them included."""
    out = [_told(log, "ended", who, None, start, stop)]
    for other in names:
        if other != who:
            out += [_told(log, claim, a, b, start, stop) for a, b in ((who, other), (other, who)) for claim in ("asked", "in_a_row", "stopped")]
    return [s for s in out if s]


def check(log, story):
    """The sentences that don't follow from the events, word for word. An honest story gives an empty list."""
    return [s for s in story if s.get("claim") not in CLAIMS or _told(log, s["claim"], s["who"], s["whom"], s["from"], s["to"]) != s]
