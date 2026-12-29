import unittest

import numpy as np

from sims import nobody_could as nobody

N = dict(nobody.OURS)


class NobodyCouldTest(unittest.TestCase):
    def test_the_report_shows_nothing_of_the_collapse(self):
        """The points never reach the strain, so a new thing and a known one give the very same numbers."""
        rng = np.random.default_rng(1)
        load, uneven = rng.uniform(0.1, 0.6, 500), rng.uniform(0.0, 0.4, 500)
        m = {"gain": 1.0, "a": 0.5, "b": 0.4, "k": 0.0}
        self.assertTrue((nobody.effect(m, load, uneven) == nobody.effect({**m, "k": 2.0}, load, uneven)).all())
        self.assertGreater(nobody.effect(m, 0.9, 0.8) - nobody.effect({**m, "k": 2.0}, 0.9, 0.8), 1.0)

    def test_what_is_beyond_them_looks_to_them_as_it_does_to_him(self):
        """With no blur all three draw the same line, and agree in everything."""
        f = nobody.findings(np.random.default_rng(2), 300, 1.0, False, 0.0, N)
        agree = np.mean([w == (f["says"] > 0) for w in f["words"]])
        self.assertGreater(agree, 0.85)
        sees = nobody.findings(np.random.default_rng(2), 300, 1.0, False, 1.0, N)
        self.assertTrue(all((w == sees["helps"]).all() for w in sees["words"]))

    def test_choices_follow_the_price(self):
        f = {"says": np.array([1.0, 1.0, 1.0]), "helps": np.array([True, True, False])}
        does, out, value = nobody.choices(f, np.array([0.99, 0.7, 0.1]), {**N, "tells": 1.0})
        self.assertEqual(list(does), [1, 2, 0])
        self.assertEqual(list(out), [1, 1, 0])
        self.assertAlmostEqual(value[1], 1 - N["trial"])

    def test_the_rule_signs_nothing_untried(self):
        f = nobody.findings(np.random.default_rng(3), 200, 0.4, False, 0.0, N)
        does, _, _ = nobody.choices(f, np.full(200, 0.99), N, rule=True)
        self.assertNotIn(1, does)

    def test_the_story_can_fail(self):
        """If the new things don't collapse, trusting their word does no harm."""
        out = nobody.run({"ours": {"strain": 0.0}}, 4)
        self.assertLess(abs(out["more_harm"]), 2)

    def test_same_seed_same_result(self):
        self.assertEqual(nobody.run({}, 5), nobody.run({}, 5))


if __name__ == "__main__":
    unittest.main()
