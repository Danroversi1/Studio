import unittest

import numpy as np

from sims import who_could_have as m


class WhoCouldHave(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.life = m.run({}, 110001)

    def test_the_three_shares_add_up_to_the_whole(self):
        r = self.life
        whole = r["harm_quiet_unaware_races"] - r["harm_speaks_knows_waits"]
        self.assertAlmostEqual(r["share_ilya"] + r["share_approval"] + r["share_armand"], whole)

    def test_every_step_helps_whatever_came_before(self):
        r = self.life
        for who in ("speaks_{}_{}", "quiet_{}_{}"):
            for knows in ("knows", "unaware"):
                self.assertLess(r["harm_" + who.format(knows, "waits")], r["harm_" + who.format(knows, "races")])

    def test_a_weight_of_one_changes_no_belief(self):
        p = np.array([0.1, 0.5, 0.9])
        self.assertTrue(np.allclose(m.believes(p, 1.0), p))

    def test_mr_x_takes_his_time_if_nobody_is_behind_him(self):
        p, g, h = np.array([0.25]), np.array([3.0]), np.array([5.0])
        self.assertEqual(m.does(p, g, h, np.array([0.05, 0.25, 0.7, 0.0]))[0], 1)
        self.assertEqual(m.does(p, g, h, m.SEEN)[0], 2)

    def test_if_ilya_speaks_anyway_johnny_changes_nothing(self):
        self.assertEqual(self.life["johnny_spares"], 0)

    def test_it_settles(self):
        long = m.run({"ours": {"rounds_race": 400}}, 110001)
        self.assertAlmostEqual(self.life["armand_waits_told_unaware"], long["armand_waits_told_unaware"], delta=1)

    def test_same_seed_same_life(self):
        self.assertEqual(self.life, m.run({}, 110001))


if __name__ == "__main__":
    unittest.main()
