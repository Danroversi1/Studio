import unittest

import numpy as np

from sims import each_fix as m


class EachFix(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.life = m.run({}, 110001)

    def one(self, act, beyond=False, **change):
        n = {**m.OURS, **change}
        s = m.begin(5000, n)
        return m.term(np.random.default_rng(0), s, np.full(5000, act), np.full(5000, beyond), n, n["months"])

    def test_a_trial_shows_its_own_fault_and_not_the_one_that_needs_many_places(self):
        for beyond in (False, True):
            tried, at_once = (self.one(act, beyond)[3].mean() for act in (2, 3))
            self.assertAlmostEqual(tried, at_once, delta=0.02)          # it only spares the harm of a bad one
        hidden = self.one(2, True, fault=0.0, appears=0.0)[0]["hidden"].mean()
        self.assertAlmostEqual(hidden, m.OURS["hidden_beyond"], delta=0.03)

    def test_nothing_new_fails_if_nothing_is_used(self):
        for act in (0, 4, 5):
            self.assertEqual(self.one(act, True)[4].max(), 0)

    def test_taking_it_out_ends_the_harm_and_half_leaves_half(self):
        self.assertEqual(self.one(4)[0]["wide"].max(), 0)
        self.assertAlmostEqual(self.one(5)[0]["wide"].mean(), m.OURS["first"] / 2)

    def test_the_same_world_until_somebody_chooses_otherwise(self):
        n = {**m.OURS, "people": 1000}
        worth = m.learns(np.random.default_rng(1), n)
        free, capped = (m.chain(np.random.default_rng(2), worth, True, n, most=k)[3] for k in (4, 1))
        np.testing.assert_array_equal(free[0]["new"], capped[0]["new"])
        np.testing.assert_array_equal(free[1]["asked"], capped[1]["asked"])
        self.assertFalse(np.isin(capped[1]["act"], (1, 2, 3))[np.isin(capped[0]["act"], (1, 2, 3))].any())

    def test_who_knows_does_no_worse(self):
        self.assertGreater(self.life["knowing_better"], -0.05)
        self.assertLess(self.life["net_knows_ordinary"], self.life["net_leave_ordinary"])

    def test_without_the_hidden_fault_a_repair_is_as_good_as_in_ordinary_kinds(self):
        life = m.run({"dial": ["hidden_beyond", 0.05]}, 110001)
        self.assertAlmostEqual(life["harm_most1_beyond"], life["harm_most1_ordinary"], delta=0.01)

    def test_same_seed_same_life(self):
        self.assertEqual(self.life, m.run({}, 110001))


if __name__ == "__main__":
    unittest.main()
