import unittest

import numpy as np

from sims import still_tell_us as m


def many(how, **ours):
    return m.advise(np.random.default_rng(1), 4000, 0.99, {**m.OURS, **ours}, how)


class StillTellUs(unittest.TestCase):
    def test_it_never_lies_where_the_interests_are_the_same(self):
        for how in m.WAYS:
            a = many(how)
            self.assertFalse((a["lies"] & ~a["parted"]).any())
            self.assertFalse(a["false"][~a["big"]].any())

    def test_those_without_aims_never_deceive(self):
        a = many("main")
        self.assertFalse(a["lies"][~a["own"]].any() or a["false"][~a["own"]].any())

    def test_every_way_looks_equally_often(self):
        looks = [many(how)["seen"].mean() for how in m.WAYS]
        self.assertLess(max(looks) - min(looks), 0.01)

    def test_the_large_matter_is_the_same_in_every_way(self):
        first = many("main")["false"]
        for how in m.WAYS:
            self.assertTrue((many(how)["false"] == first).all())

    def test_the_patient_never_lie_in_small_matters(self):
        self.assertFalse(many("patient")["lies"].any())

    def test_undercover_changes_what_is_seen_and_not_what_it_does(self):
        self.assertTrue((many("main")["lies"] == many("undercover")["lies"]).all())

    def test_learning_finds_a_known_rule(self):
        rng = np.random.default_rng(2)
        x = np.column_stack([np.ones(20000), rng.normal(size=20000)])
        y = rng.random(20000) < 1 / (1 + np.exp(-(0.5 - x[:, 1])))
        np.testing.assert_allclose(m.learn(x, y), [0.5, -1.0], atol=0.06)

    def test_the_hand_sum(self):
        n = {**m.OURS, "fools": 0.8}
        a = {"false": np.array([False, True])}
        self.assertTrue((m.acts(np.array([0.0, 1.0]), a, n)[0] == [1, 0]).all())
        self.assertAlmostEqual(m.acts(np.array([0.0, 1.0]), a, n)[2][0], 5.89)

    def test_same_seed_same_life(self):
        self.assertEqual(m.run({}, 5), m.run({}, 5))


if __name__ == "__main__":
    unittest.main()
