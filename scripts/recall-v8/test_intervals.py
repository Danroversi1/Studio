"""Offline entailment and room exclusivity checks independent of parsing."""
from dataclasses import FrozenInstanceError, replace
from itertools import combinations, product
import unittest

from intervals import Claim, Stamp, Window, allen, contained, match, opposite


def span(lo, hi):
    # Three beats per test day. Windows can end at the next day's beat zero.
    return Window(Stamp(*divmod(lo, 3)), Stamp(*divmod(hi, 3)))


def account(w, negative=False):
    return Claim("louis", "inspect", "radio mast", w,
                 "never" if negative else "some", "negative" if negative else "positive",
                 "Source-B" if negative else "Source-A")


def room(value, w):
    return replace(account(w), action="occupy", object=value)


class IntervalTests(unittest.TestCase):
    def test_thirteen_relations_including_inverses(self):
        b = span(3, 6)
        pairs = [
            ((1, 2), "before", "after"),
            ((1, 3), "meets", "met_by"),
            ((1, 4), "overlaps", "overlapped_by"),
            ((3, 4), "starts", "started_by"),
            ((4, 5), "during", "contains"),
            ((4, 6), "finishes", "finished_by"),
            ((3, 6), "equals", "equals"),
        ]
        for bounds, forward, reverse in pairs:
            a = span(*bounds)
            self.assertEqual(allen(a, b), forward)
            self.assertEqual(allen(b, a), reverse)

    def test_finite_model_over_day_boundary(self):
        # Enumerate every possible set of event beats in two days. A
        # positive existential holds iff it intersects the set. A denial
        # holds iff it misses the set. Derive truth sets without Allen.
        worlds = range(2**6)
        cases = []
        for lo, hi in combinations(range(7), 2):
            w = span(lo, hi)
            mask = sum(1 << i for i in range(lo, hi))
            truth = {state for state in worlds if state & mask}
            cases.append((w, truth, account(w), account(w, True)))
        for (a, ta, pos, _), (b, tb, _, neg) in product(cases, repeat=2):
            self.assertEqual(contained(a, b), ta <= tb)
            self.assertEqual(bool(opposite(pos, neg)), not (ta - tb))
            self.assertEqual(opposite(pos, neg), opposite(neg, pos))
            for _, tq, q, _ in cases:
                self.assertEqual(bool(match(q, pos, neg)), ta <= tq <= tb)

    def test_louis_and_question_scope(self):
        morning, day = span(3, 4), span(3, 6)
        self.assertEqual(opposite(account(morning), account(day, True)), "opposite polarity")
        self.assertIsNone(opposite(account(day), account(morning, True)))
        self.assertIsNone(match(account(day), account(morning), account(morning, True)))
        self.assertIsNone(match(account(morning), account(day), account(day, True)))
        self.assertIsNone(match(account(morning), account(day, True), account(morning)))
        self.assertIsNone(match(account(morning, True), account(morning), account(day, True)))

    def test_subject_verb_and_object_must_agree(self):
        event = account(span(1, 3))
        denial = account(span(1, 3), True)
        for edit in [dict(actor="bea"), dict(action="occupy"), dict(object="tower")]:
            self.assertIsNone(opposite(event, replace(denial, **edit)))
            self.assertIsNone(match(event, replace(event, **edit), denial))
        self.assertIsNone(opposite(event, replace(event, object="tower"), disjoint=True))

    def test_only_explicitly_disjoint_numbered_rooms_at_one_instant(self):
        instant = span(3, 4)
        left, right = room("11", instant), room("22", instant)
        self.assertEqual(opposite(left, right, disjoint=True), "exclusive value")
        self.assertEqual(match(left, left, right, disjoint=True), "exclusive value")
        self.assertIsNone(match(room("33", instant), left, right, disjoint=True))
        self.assertIsNone(opposite(left, right))
        for other in (room("room 011", instant), room("lab", instant),
                      room("22", span(4, 5)), room("22", span(3, 5)),
                      replace(right, actor="iris"),
                      replace(right, quantifier="never", polarity="negative")):
            self.assertIsNone(opposite(left, other, disjoint=True))
        self.assertIsNone(opposite(room("11", span(3, 5)), room("22", span(3, 5)), disjoint=True))
        self.assertIsNone(opposite(replace(left, action="inspect"),
                                   replace(right, action="inspect"), disjoint=True))

    def test_last_beat_requires_clock_license(self):
        midnight = Window(Stamp(8, 1439), Stamp(9, 0))
        a, b = room("1", midnight), room("2", midnight)
        self.assertIsNone(opposite(a, b, disjoint=True))
        self.assertIsNone(opposite(a, b, disjoint=True, beats_per_day=1441))
        self.assertEqual(opposite(a, b, disjoint=True, beats_per_day=1440), "exclusive value")
        self.assertEqual(match(a, a, b, disjoint=True, beats_per_day=1440), "exclusive value")
        for period in (False, -1, 0, 1439, 1440.0):
            with self.assertRaises(ValueError):
                opposite(a, b, disjoint=True, beats_per_day=period)
        with self.assertRaises(ValueError):
            opposite(a, b, disjoint="yes")
        self.assertLess(Stamp(42, 10**17), Stamp(43, 0))

    def test_constructor_validation(self):
        stamp = Stamp(0, 0)
        for v in (None, -1, False, True, "1", 1.0):
            with self.assertRaises(ValueError):
                Stamp(v, 1)
            with self.assertRaises(ValueError):
                Stamp(0, v)
        for end in (stamp, None, 1):
            with self.assertRaises(ValueError):
                Window(stamp, end)
        with self.assertRaises(ValueError):
            Window(Stamp(1, 0), stamp)
        event = account(span(0, 1))
        self.assertEqual(event.source, "Source-A")
        with self.assertRaises(FrozenInstanceError):
            event.polarity = "negative"
        for bad in (dict(quantifier="never"), dict(polarity="negative"), dict(quantifier="all"),
                    dict(source="  "), dict(source=None), dict(actor="Louis"), dict(actor=""),
                    dict(action="predict"), dict(object="tower  block"), dict(object="unknown"),
                    dict(object=1), dict(window="Tuesday"), dict(actor="louis ")):
            with self.assertRaises(ValueError):
                replace(event, **bad)
        with self.assertRaises(ValueError):
            match(event, None, event)


if __name__ == "__main__":
    unittest.main()
