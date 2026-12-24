"""One-day range adapter. Preserve v8's named-week and minute conventions.

Both "from A to B" and "between A and B" denote [A,B) in this experiment.
This is an authored convention, not a universal reading of ordinary speech.
No end time is inferred across midnight. A known window describes the claim
itself, never a publication date, visibility cutoff or receipt timestamp.
"""
from pathlib import Path
import re
import sys

sys.path.append(str(Path(__file__).resolve().parents[1]/"recall-v8"))
import timewords as clock
from intervals import Stamp, Window, contained

INTRO = re.compile(r"\b(at or after|at or before|no earlier than|no later than|"
                   r"strictly before|strictly after|between|from|before|after|until|by) ")
APPROX = re.compile(r"\b(roughly|around|approximately|about|nearly|almost|just|immediately|"
                    r"shortly|sometime|well|right) $")
DOUBLE = {"between": re.compile(r" and "), "from": re.compile(r" (?:to|until) ")}


def _endpoint(s, pos):
    # No propagation of AM/PM from one endpoint to the other.
    m = clock.CLOCK.match(s, pos)
    if not m or not (m["digits"] or m["period"] or m["hour"] in ("noon","midnight","midday")):
        return None
    value = clock._minutes(m, None)
    return (value, m.end()) if value is not None else None


def resolve(text: str, event: Window | None = None) -> Window | None:
    if type(text) is not str or not text.strip():
        return None
    s = " ".join(text.casefold().replace("’", "'").split())
    s = re.sub(r"(?<![a-z])([ap])\.? *m\.?(?![a-z])", r" \1m", s)
    s = " ".join(s.split())
    # Preserve offset expressions such as "ten minutes before noon" and
    # ordinary non-temporal uses of "by" and "from".
    offsets = [(m.start(),m.end()) for m in clock.CLOCK.finditer(s) if m["offset"]]
    for intro in INTRO.finditer(s):
        word = intro[1]
        if any(lo < intro.start() < hi for lo,hi in offsets):
            continue
        if word in ("by","from") and not clock.CLOCK.match(s,intro.end()):
            continue
        break
    else:
        return clock.resolve(text,event)
    if APPROX.search(s[:intro.start()]):
        return None
    first = _endpoint(s,intro.end())
    if first is None:
        return None
    t, pos = first
    if word in DOUBLE:
        connector = DOUBLE[word].match(s,pos)
        second = _endpoint(s,connector.end()) if connector else None
        if second is None:
            return None
        low, high, pos = t, *second
    elif word in ("after","strictly after","at or after","no earlier than"):
        low, high = t + int(word in ("after","strictly after")), 1440
    else:
        low, high = 0, t + int(word in ("at or before","no later than","by"))
    if not low < high:
        return None

    rest = s[:intro.start()] + " interval " + s[pos:]
    if re.search(r"\b(all day|whole day|entire day|all of|or|through|to midnight)\b",rest):
        return None
    if event is not None:
        if clock.resolve(rest,event) is None:
            return None
        if not clock.DAY.search(rest):
            rest += " on "+clock.DAYS[event.start.day-1]
    outer = clock.parse_window(rest)
    if outer is None:
        return None
    day = outer.start.day
    # Residual precision other than weekday or named phase signals another
    # time mention. Never combine it with the recognized range.
    if (outer.end.day-day)*1440 + outer.end.beat - outer.start.beat <= 1:
        return None
    lower = max(outer.start,Stamp(day,low))
    upper = min(outer.end,Stamp(day+high//1440,high%1440))
    if lower>=upper:
        return None
    window = Window(lower,upper)
    if event is None:
        return window
    return event if contained(event,window) else None
