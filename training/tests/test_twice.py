import unittest

import numpy as np

from sims import another_event, twice
from sims.twice import CALL, HE, HELP, ITSELF, OUT, TEAM

N = twice.OURS


def world(k=2000, wide=0.99, lean=2.5, quiet=20):
    return {"wide": np.full(k, wide), "lean": np.full(k, lean), "quiet": np.full(k, quiet)}


STAY = np.zeros(another_event.SHAPE) + np.array([0.0, 1.0])      # leaving it always looks better


class Twice(unittest.TestCase):
    def lives(self, act, works=True, cause=another_event.THING, stops=True, n=N, k=2000):
        return twice.after(np.random.default_rng(1), world(k), np.full(k, act), np.full(k, works), np.full(k, cause), np.full(k, stops), n, STAY)[0]

    def test_a_repair_that_works_ends_it_and_one_that_fails_makes_it_worse(self):
        self.assertLess(self.lives(CALL).max(), self.lives(HELP).min())
        self.assertGreater(self.lives(CALL, works=False).mean(), self.lives(CALL).mean())

    def test_what_came_from_elsewhere_comes_again_after_a_repair(self):
        self.assertGreater(self.lives(CALL, cause=another_event.ELSEWHERE, stops=False).mean(), self.lives(CALL).mean() + 5)

    def test_the_crew_takes_out_and_helps_no_more_than_it_can(self):
        none = {**N, "crew": 0.0}
        a, b = (self.lives(x, n=none) for x in (HELP, OUT))
        np.testing.assert_allclose(a, b)
        self.assertLess(self.lives(OUT).mean(), a.mean())
        self.assertLess(self.lives(HELP).mean(), a.mean())

    def test_if_it_never_comes_again_helping_beats_taking_it_out(self):
        never = {**N, "again": 0.0}
        self.assertLess(self.lives(HELP, n=never).mean(), self.lives(OUT, n=never).mean())

    def test_only_his_own_success_says_something_about_him(self):
        rng = np.random.default_rng(2)
        he, team, itself = (twice.someone(rng, p, 100000, N) for p in (HE, TEAM, ITSELF))
        self.assertGreater(he[0].mean(), team[0].mean() + 0.05)
        self.assertGreater(he[1].mean(), team[1].mean() + 0.02)
        self.assertAlmostEqual(team[0].mean(), itself[0].mean(), delta=0.01)
        self.assertAlmostEqual(twice.someone(rng, HE, 100000, N, tells=False)[0].mean(), N["able"], delta=0.01)

    def test_nobody_learns_from_no_cases(self):
        np.testing.assert_array_equal(twice.shift(np.zeros((3, 3)), np.zeros((3, 3)), 0), np.zeros((3, 3)))
        np.testing.assert_allclose(twice.shift(np.array([10.0]), np.array([2]), 3), [2.0])

    def test_the_same_seed_gives_the_same_numbers_and_the_world_is_the_same_for_every_past(self):
        small = {"ours": {"lives": 1500, "times": 6, "people": 60}}
        a, b = twice.run(small, 110000), twice.run(small, 110000)
        self.assertEqual(a, b)
        new = twice.run({"ours": {**small["ours"], "deep_known": 0}}, 110000)
        self.assertEqual(a["net_call"], new["net_call"])


if __name__ == "__main__":
    unittest.main()
