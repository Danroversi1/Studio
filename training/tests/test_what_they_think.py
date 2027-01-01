import unittest

from sims import what_they_think as think
from sims.what_they_think import MOMENTS, OURS, SIGNS


class WhatTheyThinkTest(unittest.TestCase):
    def test_line_by_hand(self):
        """Through (0, 0.6) and (1, 0.2): 0.4 halfway, and never above 1 or below 0."""
        points = [(0.0, 0.6, 5), (1.0, 0.2, 5)]
        self.assertAlmostEqual(think.line(points, 0.5), 0.4)
        self.assertEqual(think.line(points, -9), 1.0)
        self.assertEqual(think.line(points, 9), 0.0)

    def test_he_never_saw_what_they_do_when_they_think_he_does_not_know(self):
        _, _, _, times = think.ordinary(1, OURS)
        for sign in ("failed", "away", "new_system"):
            self.assertEqual([times[i][sign] for i in range(2)], [0, 0])
        self.assertGreater(times[0]["receipt"], 0)

    def test_he_has_seen_the_sign_from_the_other_side(self):
        _, saw, _, _ = think.ordinary(1, OURS)
        self.assertLess(saw[0]["new_system"], 0.1)
        self.assertGreater(saw[0]["word"], 0.4)

    def test_perspective_does_not_ask_how_it_looks(self):
        saw = {s: 0.5 for s in SIGNS} | {"receipt": 0.4, "rumour": 0.1, "failed": 0.0, "new_system": 0.0}
        theirs = {s: 0.7 * (1 - saw[s]) for s in SIGNS}
        times = {s: 0 if s in ("failed", "away", "new_system") else 9 for s in SIGNS}
        for moment in ("failed", "new_system"):
            self.assertAlmostEqual(think.expects("perspective", moment, saw, theirs, times), 0.7)

    def test_what_he_cannot_see_changes_nothing(self):
        """If he doesn't know what they saw, he does the same whichever it was."""
        out = think.run({}, 4)
        self.assertEqual(len({out[f"does_{moment}_unaware"] for moment in MOMENTS}), 1)

    def test_somebody_who_does_not_heed_the_sign_acts_alike(self):
        out = think.run({"ours": {"heed": 0}}, 4)
        self.assertEqual(len({out[f"they_{moment}"] for moment in MOMENTS}), 1)

    def test_same_seed_same_result(self):
        self.assertEqual(think.run({}, 5), think.run({}, 5))


if __name__ == "__main__":
    unittest.main()
