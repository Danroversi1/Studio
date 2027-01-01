import unittest

import numpy as np

from sims import he_read_it as read

N = dict(read.OURS)


class HeReadItTest(unittest.TestCase):
    def test_his_line_is_right_about_what_he_can_think_in(self):
        """No blur and nothing new: the line gives the effect in harsher conditions exactly."""
        rng = np.random.default_rng(1)
        m = {"gain": np.array([1.0]), "a": np.array([0.5]), "b": np.array([0.4]), "k": np.array([0.0])}
        load, uneven = rng.uniform(0.1, 0.7, (1, 10)), rng.uniform(0, 0.5, (1, 10))
        shown = read.effect({k: x[:, None] for k, x in m.items()}, load, uneven)
        at = np.array([0.9]), np.array([0.8])
        f = read.reads(load, uneven, shown, at)
        self.assertAlmostEqual(f["says"][0], 1 - 0.45 - 0.32)
        self.assertAlmostEqual(f["misfit"][0], 0, places=6)

    def test_a_new_thing_looks_the_same_where_they_tested(self):
        """At mild strain the collapse takes away almost nothing, at harsh strain a lot."""
        known = {"gain": 1.0, "a": 0.5, "b": 0.4, "k": 0.0}
        new = {**known, "k": 2.0}
        self.assertLess(read.effect(known, 0.4, 0.2) - read.effect(new, 0.4, 0.2), 0.01)
        self.assertGreater(read.effect(known, 0.9, 0.8) - read.effect(new, 0.9, 0.8), 1.0)

    def test_the_learning_finds_a_known_line(self):
        rng = np.random.default_rng(2)
        x = np.stack([np.ones(40000), rng.normal(size=40000)], -1)
        y = rng.random(40000) < 1 / (1 + np.exp(-(0.5 + x[:, 1])))
        b = read.learn(x, y, np.ones(40000))
        self.assertAlmostEqual(b[0], 0.5, delta=0.05)
        self.assertAlmostEqual(b[1], 1.0, delta=0.05)

    def test_nobody_tells_him_which_kind_it_is(self):
        f = read.findings(np.random.default_rng(3), 50, 0.5, False, False, N)
        other = {**f, "new": ~f["new"], "helps": ~f["helps"]}
        self.assertTrue((read.signs(f) == read.signs(other)).all())

    def test_the_story_can_fail(self):
        """If nothing is new to him, he isn't deceived."""
        out = read.run({"ours": {"new_now": 0.4, "strain": 0.0}}, 4)
        self.assertLess(abs(out["deceived"]), 10)

    def test_same_seed_same_result(self):
        self.assertEqual(read.run({}, 5), read.run({}, 5))


if __name__ == "__main__":
    unittest.main()
