import unittest

import numpy as np

from sims import ilya_decides as m


class IlyaDecides(unittest.TestCase):
    def test_what_mr_x_hears(self):
        d = {"late": np.array([True, False, False] * 4), "true": np.array([True, True, False] * 4)}
        said = m.says(d, np.repeat([0, 1, 2, 3], 3))
        self.assertEqual(said.tolist(), [0, 0, 0, 1, 1, 1, 0, 2, 0, 1, 2, 3])

    def test_warnings_are_as_often_right_as_the_hand_sum_says(self):
        d = m.deal(np.random.default_rng(1), 200000, m.OURS)
        right = 0.35 * (0.1 * 0.99 + 0.9 * 0.35)
        wrong = 0.65 * (0.1 * 0.01 + 0.9 * 0.2)
        self.assertAlmostEqual(d["harmful"].mean(), right / (right + wrong), delta=0.005)

    def test_a_message_weighs_what_the_hand_sum_says(self):
        d = m.deal(np.random.default_rng(2), 200000, m.OURS)
        weight = m.weigh(d, np.ones(200000, int))
        self.assertAlmostEqual(weight[1], (0.099 + 0.315) / (0.001 + 0.18), delta=0.05)
        self.assertAlmostEqual(weight[0], (1 - 0.414) / (1 - 0.181), delta=0.02)

    def test_a_heavier_message_never_makes_mr_x_bolder(self):
        d = m.deal(np.random.default_rng(3), 5000, m.OURS)
        one = np.zeros(5000, int)
        light, heavy = (m.goes(d, one, np.array([w, 1, 1, 1.0])) for w in (1.0, 5.0))
        self.assertFalse((heavy & ~light).any())

    def test_wrong_warnings_cost_him_and_silence_does_not(self):
        d = {"harmful": np.array([False, False, True, True])}
        hurt, cost = m.costs(d, np.array([0, 1, 1, 2]), np.array([0, 1, 1, 2]), np.array([True, False, True, False]), m.OURS)
        self.assertEqual(cost[0], 0)
        self.assertEqual(cost[1], m.OURS["name"])
        self.assertEqual((hurt[2], cost[2]), (1, m.OURS["care"]))
        self.assertLess(hurt[3], 0.2)

    def test_if_no_source_sees_a_test_tells_nothing(self):
        r = m.run({"ours": {"sees": 0.0}}, 110004)
        self.assertAlmostEqual(r["weight_came_true_both"], r["weight_untested_both"], delta=0.5)

    def test_if_he_does_not_care_he_keeps_it(self):
        r = m.run({"ours": {"care": 0.0}}, 110005)
        self.assertEqual([r[f"decline_{u}"] for u in ("calm", "pressed", "rushed")], [100, 100, 100])

    def test_same_seed_same_life(self):
        self.assertEqual(m.run({}, 110006), m.run({}, 110006))


if __name__ == "__main__":
    unittest.main()
