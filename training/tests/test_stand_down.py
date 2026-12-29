import unittest

import numpy as np

from sims import stand_down as m

ONE = (np.array([0.2]), np.array([3.0]), np.array([5.0]))


class StandDown(unittest.TestCase):
    def test_a_rival_who_leaves_is_as_in_the_race_of_round_118(self):
        v = m.mr_x(ONE, np.array([1.0, 0, 0, 0]))[:, 0]
        self.assertAlmostEqual(v[0], 0)
        self.assertAlmostEqual(v[1], 0.8 * 3 - 0.2 * 5)

    def test_whoever_waits_takes_what_mr_x_leaves(self):
        gone, waits = (m.mr_x(ONE, np.array(x))[:, 0] for x in ([1.0, 0, 0, 0], [0, 0, 0, 1.0]))
        self.assertAlmostEqual(gone[0] - waits[0], 0.5 * 3 * 0.8 * 0.95)
        self.assertAlmostEqual(gone[1] - waits[1], 0.2 * 0.5 * 3 * 0.8 * 0.95)

    def test_if_mr_x_leaves_it_waiting_is_worth_the_whole_thing(self):
        n = {**m.OURS, "care": 0.0}
        v = m.armand(ONE, np.tile([1.0, 0, 0], (3, 1)), np.zeros(3), n)[:, 0]
        self.assertAlmostEqual(v[-1], m.alone(*ONE).max())

    def test_only_a_broken_promise_costs_him_his_word(self):
        acts, harm = np.full((3, 3), 1 / 3), np.zeros(3)
        cost = [m.armand(ONE, acts, harm, {**m.OURS, "word": w})[:, 0] for w in (0.0, 1.0)]
        self.assertEqual(np.round(cost[0] - cost[1], 9).tolist(), [0, 0, 0, 1, 1, 1, 0, 0])

    def test_harm_of_mr_x_weighs_the_same_whatever_armand_does_after_the_same_words(self):
        acts, harm = np.full((3, 3), 1 / 3), np.array([0.1, 0.2, 0.3])
        light, heavy = (m.armand(ONE, acts, harm, {**m.OURS, "care": c})[:, 0] for c in (0.0, 1.0))
        self.assertTrue(np.allclose(light - heavy, harm[m.WORD]))

    def test_it_settles(self):
        a, b = (m.run({"ours": {"rounds": r}}, 110004) for r in (150, 800))
        for k in ("waits_free", "harm_free", "slows_x"):
            self.assertAlmostEqual(a[k], b[k], delta=2)

    def test_same_seed_same_life(self):
        self.assertEqual(m.run({}, 110006), m.run({}, 110006))


if __name__ == "__main__":
    unittest.main()
