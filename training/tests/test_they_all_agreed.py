import unittest

import numpy as np

from sims import they_all_agreed as taa

N = dict(taa.OURS)


def many(over=None, k=200000):
    return taa.findings(np.random.default_rng(1), k, 200, {**N, **(over or {})})


class TheyAllAgreedTest(unittest.TestCase):
    def test_a_yes_makes_a_failure_rarer(self):
        """The readers are good at their work: what they passed fails less often than what they questioned."""
        d = many()
        self.assertLess(d["failed"][d["passed"]].mean(), d["failed"][~d["passed"]].mean())

    def test_he_never_hears_two_outcomes(self):
        d = many()
        self.assertFalse((d["failed"] & d["worked"]).any())
        self.assertTrue((~d["failed"] & ~d["worked"]).any())

    def test_a_sharp_mind_does_little_harm(self):
        self.assertLess(many({"mind": 3.0, "local": 0.0})["harm"].mean(), many({"mind": 0.0})["harm"].mean())

    def test_he_finds_the_weights_that_made_the_past(self):
        rng = np.random.default_rng(2)
        x = np.stack([np.ones(50000), rng.random(50000) < 0.5, rng.random(50000) < 0.5], 1).astype(float)
        w = np.array([-1.0, 0.8, -0.5])
        self.assertTrue(np.allclose(taa.learn(x, rng.random(50000) < taa.expit(x @ w)), w, atol=0.08))

    def test_adding_up_can_never_turn(self):
        self.assertTrue(all(taa.run({}, s)["added_turns"] == 0 for s in range(110000, 110030)))

    def test_only_asking_tells_a_mishap_apart(self):
        out = taa.run({}, 3)
        self.assertEqual(out["joined_mishap"], out["joined_passed_failed"])
        self.assertNotEqual(out["asks_mishap"], out["asks_passed_failed"])

    def test_every_life_gives_the_same_numbers(self):
        self.assertEqual(set(taa.run({}, 1)), set(taa.run({"ours": {"local": 0.0}}, 2)))

    def test_same_seed_same_result(self):
        self.assertEqual(taa.run({}, 5), taa.run({}, 5))


if __name__ == "__main__":
    unittest.main()
