import random
import unittest

from sims import what_she_saw as saw


class WhatSheSawTest(unittest.TestCase):
    def test_the_fit_by_hand(self):
        """y = 1 + 2x, many times over: the pull to nothing hardly counts."""
        xs = [i / 10 for i in range(-20, 21)] * 200
        a, b = saw.fit([[1.0, x] for x in xs], [1 + 2 * x for x in xs])
        self.assertAlmostEqual(a, 1.0, places=3)
        self.assertAlmostEqual(b, 2.0, places=3)

    def test_same_number_of_fitted_numbers(self):
        r = {"his": 0.1, "reached": 0.3, "holds": 0.3}
        self.assertEqual(len(saw.rows_for("flexible", r, 0.3)), len(saw.rows_for("perspective", r, 0.3)))
        self.assertAlmostEqual(saw.rows_for("perspective", r, 0.3)[2], 0.2)
        self.assertEqual(saw.rows_for("perspective", r, None)[2], 0.0)

    def test_what_he_could_not_see_changes_nothing_he_says(self):
        """She has learned something out of his sight. He says the same as if she hadn't."""
        out = saw.run({}, 3)
        for name in saw.SITUATIONS:
            for way in saw.WAYS:
                if way != "belief":
                    self.assertEqual(out[f"plain_{name}_says_{way}"], out[f"out_of_sight_{name}_says_{way}"])

    def test_they_differ_only_by_what_they_witnessed(self):
        """Over many routes each sees about as many failures as their stretch had."""
        draw = random.Random(1)
        n = saw.OURS
        rows = [saw.route(draw, (0, 1), (1.0, 1.0), 0.65, n) for _ in range(500)]
        his = sum(r["his"] for r in rows) / 500
        self.assertLess(his, -0.1)
        self.assertGreater(sum(r["reached"] for r in rows) / 500, 0.1)
        self.assertTrue(all(r["reached"] == r["holds"] for r in rows))   # the same way of learning, the same view

    def test_same_seed_same_result(self):
        self.assertEqual(saw.run({}, 5), saw.run({}, 5))


if __name__ == "__main__":
    unittest.main()
