"""Compare asserted events in one already verified Story Time scope.

These are times of the alleged event. A statement's occurrence, source and
receipt time must be checked separately, before a reader can access a claim.
Returning no conflict is silent about whether either account is true.
"""
from dataclasses import dataclass
import re


@dataclass(frozen=True, order=True)
class Stamp:
    day: int
    beat: int

    def __post_init__(self):
        if any(type(v) is not int or v < 0 for v in (self.day, self.beat)):
            raise ValueError("Expected nonnegative integer day and beat")


@dataclass(frozen=True)
class Window:
    """A nonempty half-open interval [start, end)."""
    start: Stamp
    end: Stamp

    def __post_init__(self):
        if type(self.start) is not Stamp or type(self.end) is not Stamp or self.start >= self.end:
            raise ValueError("Expected two strictly increasing story timestamps")


def allen(a: Window, b: Window) -> str:
    """Allen relation of the first interval to the second."""
    if type(a) is not Window or type(b) is not Window:
        raise ValueError("Expected two windows")
    if a.end < b.start:
        return "before"
    if a.end == b.start:
        return "meets"
    if b.end < a.start:
        return "after"
    if b.end == a.start:
        return "met_by"
    if a.start == b.start:
        if a.end == b.end:
            return "equals"
        return "starts" if a.end < b.end else "started_by"
    if a.end == b.end:
        return "finishes" if a.start > b.start else "finished_by"
    if a.start < b.start:
        return "overlaps" if a.end < b.end else "contains"
    return "during" if a.end < b.end else "overlapped_by"


def contained(a: Window, b: Window) -> bool:
    return allen(a, b) in {"during", "starts", "finishes", "equals"}


def _known(s):
    return (type(s) is str and s != "" and s.strip() == s
            and s.casefold() not in {"unknown", "none", "null", "n/a", "?"})


@dataclass(frozen=True)
class Claim:
    actor: str
    action: str
    object: str
    window: Window
    quantifier: str
    polarity: str
    source: str

    def __post_init__(self):
        for term in (self.actor, self.action, self.object):
            if not _known(term) or " ".join(term.lower().split()) != term:
                raise ValueError("Expected a known canonical lower-case term")
        if self.action not in {"inspect", "occupy"} or type(self.window) is not Window:
            raise ValueError("Unsupported relation or missing interval")
        if (type(self.quantifier) is not str or type(self.polarity) is not str or
                (self.quantifier, self.polarity) not in {("some", "positive"), ("never", "negative")}):
            raise ValueError("Expected some/positive or never/negative")
        if not _known(self.source):
            raise ValueError("Expected a source reference")


def _validate(disjoint, beats_per_day, *claims):
    if type(disjoint) is not bool or any(type(c) is not Claim for c in claims):
        raise ValueError("Expected validated claims and an explicit boolean room premise")
    if beats_per_day is not None:
        if type(beats_per_day) is not int or beats_per_day <= 0:
            raise ValueError("Expected a positive integer clock period")
        for c in claims:
            if max(c.window.start.beat, c.window.end.beat) >= beats_per_day:
                raise ValueError("Beat outside declared clock, use the next day at beat zero")


def _instant(w, beats_per_day):
    if w.end.day == w.start.day:
        return w.end.beat == w.start.beat + 1
    # No implicit number of beats in a Studio day. Only a licensed clock
    # identifies a last beat whose successor is the next day at beat zero.
    return (beats_per_day is not None and w.start.beat == beats_per_day - 1
            and w.end.day == w.start.day + 1 and w.end.beat == 0)


def _room(c):
    m = re.fullmatch(r"(?:room )?([0-9]+)", c.object)
    return (m[1].lstrip("0") or "0") if m else None


def _same_value(a, b):
    return (a.object == b.object or
            (a.action == "occupy" and _room(a) is not None and _room(a) == _room(b)))


def _conflict(a, b, disjoint, beats_per_day):
    if a.actor != b.actor or a.action != b.action:
        return None
    if a.polarity != b.polarity:
        pos, neg = (a, b) if a.quantifier == "some" else (b, a)
        if _same_value(pos, neg) and contained(pos.window, neg.window):
            return "opposite polarity"
    elif (disjoint and a.action == "occupy" and a.quantifier == "some"
          and a.window == b.window and _instant(a.window, beats_per_day)
          and _room(a) is not None and _room(b) is not None and _room(a) != _room(b)):
        return "exclusive value"
    return None


def opposite(a: Claim, b: Claim, *, disjoint=False, beats_per_day=None) -> str | None:
    """Symmetric incompatibility, independent of the particular question."""
    _validate(disjoint, beats_per_day, a, b)
    return _conflict(a, b, disjoint, beats_per_day)


def match(q: Claim, a: Claim, b: Claim, *, disjoint=False, beats_per_day=None) -> str | None:
    """A entails affirmative q, B conflicts with q. The two reports may
    contradict one another without both settling the question as asked.
    """
    _validate(disjoint, beats_per_day, q, a, b)
    if (q.quantifier != "some" or a.quantifier != "some"
            or a.actor != q.actor or a.action != q.action
            or not _same_value(a, q) or not contained(a.window, q.window)):
        return None
    return _conflict(q, b, disjoint, beats_per_day)
