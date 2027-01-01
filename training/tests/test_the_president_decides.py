import unittest

import numpy as np

from sims import the_president_decides as tpd

N = dict(tpd.OURS)
FREELY = np.array([-0.5, 2.0, 1.5])


class ThePresidentDecidesTest(unittest.TestCase):
    def test_break_even_of_keeping_it(self):
        """If he finds it with chance p he goes on, else Armand tries it out: 0.045 + 0.855 p."""
        self.assertAlmostEqual(tpd.harm_of(1, 0.9, N), 0.9)
        self.assertAlmostEqual(tpd.harm_of(2, 0.9, N), 0.045)
        p = 0.4
        self.assertAlmostEqual(p * 0.9 + (1 - p) * 0.045, 0.045 + 0.855 * p)

    def test_two_chances_of_harm(self):
        self.assertAlmostEqual(tpd.either(0.5, 0.5), 0.75)
        self.assertAlmostEqual(tpd.either(0.0, 0.3), 0.3)

    def test_a_good_watch_stops_the_secret_use(self):
        loose, tight = (tpd.under_watch(0.1, 3.0, 5.0, 0.5, FREELY, {**N, "watch": w}) for w in (0.0, 1.0))
        self.assertTrue(loose[1])
        self.assertFalse(tight[1])

    def test_he_declines_if_he_is_better_off_alone(self):
        self.assertTrue(tpd.under_watch(0.1, 3.0, 5.0, 1.0, np.array([0.0, 9.0, 0.0]), N)[0])
        self.assertFalse(tpd.under_watch(0.1, 3.0, 5.0, 0.0, np.array([-1.0, 9.0, 0.0]), N)[0])

    def test_without_a_hint_a_warning_never_adds_accidents(self):
        runs = [tpd.run({"ours": {"hint": 0.0}}, s) for s in range(110000, 110030)]
        self.assertLessEqual(np.mean([r["warn_over_keep"] for r in runs]), 0)

    def test_what_he_does_is_the_same_whoever_judges_him(self):
        out = tpd.run({}, 7)
        for who in tpd.PRESIDENTS:
            self.assertEqual(sum(out[f"{who}_{c}"] for c in tpd.CHOICES), 100.0)
            self.assertIn(out[f"second_by_{who}"], [out[f"second_{c}"] for c in tpd.CHOICES])

    def test_every_life_gives_the_same_numbers(self):
        keys = [set(tpd.run(a, s)) for a in ({}, {"ours": {"exception": True}}) for s in (1, 2)]
        self.assertTrue(all(k == keys[0] for k in keys))

    def test_same_seed_same_result(self):
        self.assertEqual(tpd.run({}, 5), tpd.run({}, 5))


if __name__ == "__main__":
    unittest.main()
