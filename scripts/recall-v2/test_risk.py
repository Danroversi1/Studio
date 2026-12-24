"""Small arithmetic and isolation checks for the secondary analysis."""
import csv
import io
import unittest
from fractions import Fraction

from risk import area, calibration_choice, curve, write_summary


def example(items):
    # Each item is the best score (None if absent), returned ID and answer.
    key = {i: answer for i, (_, _, answer) in enumerate(items)}
    ranks = {i: {"x": [] if score is None else [(answer, score)]}
             for i, (score, answer, _) in enumerate(items)}
    return curve(ranks, key, "x")


class RiskTests(unittest.TestCase):
    def test_zero_coverage_is_never_a_solution(self):
        points = example([(None, None, "A"), (None, None, None)])
        self.assertIsNone(points[0].risk)
        self.assertIsNone(calibration_choice(points))
        self.assertEqual(area(points, 2, 0), 0)
        with self.assertRaises(ValueError):
            area(points, 2, 2)

    def test_ties_include_both_kinds_of_error(self):
        rows = [(0.9, "A", "B"), (0.9, "B", "B"), (0.9, "C", None)]
        points = example(rows)
        self.assertEqual(points, example(rows[::-1]))
        self.assertEqual(len(points), 2)
        self.assertEqual(points[-1].risk, Fraction(2, 3))
        self.assertEqual(area(points, 3, 2), Fraction(4, 9))
        self.assertIsNone(calibration_choice(points))

    def test_maximum_can_recover_after_a_miss_and_equal_cap(self):
        points = example([(1, "A", "A"), (0.9, "B", None)] +
                         [(0.8, "B", "B")] * 8 + [(-2, "C", "B")])
        choice = calibration_choice(points)
        self.assertEqual(choice.returned, 10)
        self.assertEqual(choice.risk, Fraction(1, 10))
        self.assertEqual(choice.cutoff, 0.8)

    def test_partial_area_and_calibration_only(self):
        pts = example([(0.9, "A", "A"), (0.8, "B", None), (None, None, None)])
        other = example([(0.9, "A", "A"), (0.8, "B", None), (0.7, "A", "A")])
        self.assertEqual(area(pts, 3, 2), Fraction(1, 6))
        out = io.StringIO()
        write_summary({s: (3, {"first": pts, "second": other}) for s in ("calibration", "challenge")}, out)
        first, second, diagnostic, _ = csv.DictReader(io.StringIO(out.getvalue()))
        self.assertEqual(first["full_aurc"], "")
        self.assertEqual(first["common_returned"], "2")
        self.assertEqual(first["common_mean_risk"], second["common_mean_risk"])
        self.assertEqual(first["common_mean_risk"], "0.25000000")
        self.assertEqual(first["cutoff"], "0.9")
        self.assertEqual(diagnostic["cutoff"], "")
        self.assertEqual(diagnostic["calibration_status"], "diagnostic")

    def test_incomplete_predictions_fail(self):
        with self.assertRaises(ValueError):
            curve({}, {"q": "A"}, "x")


if __name__ == "__main__":
    unittest.main()
