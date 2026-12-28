import unittest

import numpy as np

from sims import reads_the_silence as silence
from sims.reads_the_silence import OURS, SELF

HAZARDS = np.array([0.4, 0.03, 0.0])


class ReadsTheSilenceTest(unittest.TestCase):
    def setUp(self):
        self.he = {"others": 0.5, "faces": 0.5, "eases": 0.3, "grows": 0.3}
        self.steps, self.over = silence.his_week(self.he, (0.2, 0.5), OURS), silence.afterwards(OURS)
        self.view = {"share": np.array([0.4, 0.3, 0.3]), "writes": np.array([0.8, 0.5, 0.05])}

    def test_by_hand_quick_or_slow(self):
        """GPT's sum: two kinds, even chances, four weeks without an end leave 12.8% for quick."""
        view = {"share": np.array([0.5, 0.5, 0.0]), "writes": self.view["writes"]}
        self.assertAlmostEqual(silence.beliefs(view, HAZARDS, OURS, False)[4, 0, 0], 0.6**4 / (0.6**4 + 0.97**4))

    def test_messages_that_mean_nothing_change_nothing(self):
        view = {**self.view, "writes": np.full(3, 0.4)}
        read, plain = (silence.beliefs(view, HAZARDS, OURS, m) for m in (True, False))
        for m in range(7):
            np.testing.assert_allclose(read[6, m], plain[6, m])

    def test_silence_can_point_either_way(self):
        turned = {**self.view, "writes": np.array([0.05, 0.7, 0.7])}
        plain = silence.beliefs(self.view, HAZARDS, OURS, False)[4, 0, 0]
        self.assertLess(silence.beliefs(self.view, HAZARDS, OURS)[4, 0, 0], plain)
        self.assertGreater(silence.beliefs(turned, HAZARDS, OURS)[4, 0, 0], plain)

    def test_every_road_leads_somewhere(self):
        ended, goes_on, _ = self.steps
        np.testing.assert_allclose((ended + goes_on).sum(axis=2), 1.0)

    def test_nobody_comes_and_he_does_nothing(self):
        does = np.full((21, 21, SELF), silence.ACTS.index("withdraw"))
        _, harm, asked, idle = silence.lives(self.steps, self.over, does, np.zeros(does.shape, dtype=bool), 2, HAZARDS,
                                             self.view["writes"], {**OURS, "price": 0.0})
        self.assertAlmostEqual(harm, silence.YEAR)
        self.assertAlmostEqual(idle, OURS["weeks"])
        self.assertEqual(asked, 0.0)

    def test_what_he_plans_is_what_he_gets_if_he_is_right(self):
        """If his picture is true, more evidence is never worse: reading >= calendar >= frozen."""
        n, worth = {**OURS, "price": 0.0}, {}
        for way in ("calendar", "reading", "asking"):
            plan = silence.plan(self.steps, self.over, self.view, HAZARDS, n, way)
            worth[way] = sum(self.view["share"][k] * silence.lives(self.steps, self.over, *plan, k, HAZARDS, self.view["writes"],
                                                                   n)[0] for k in range(3))
        self.assertGreaterEqual(worth["reading"], worth["calendar"] - 1e-9)
        self.assertGreaterEqual(worth["asking"], worth["reading"] - 1e-9)

    def test_messages_of_another_case_do_no_harm_if_messages_mean_nothing(self):
        out = silence.run({}, 1)
        self.assertAlmostEqual(out["over_shuffled_muffled"], 0.0)


if __name__ == "__main__":
    unittest.main()
