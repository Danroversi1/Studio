import unittest

import numpy as np

from sims import it_could_tell as ict

N = dict(ict.OURS)


class ItCouldTellTest(unittest.TestCase):
    def test_without_checks_it_is_what_people_thought(self):
        self.assertTrue(np.allclose(ict.trust(N, 0, 0.3), [0.99, 0.007, 0.003]))

    def test_checks_show_that_it_sees_and_not_what_it_wants(self):
        few, many = (ict.trust(N, k, 0.3) for k in (2, 30))
        self.assertLess(many[0], few[0])
        self.assertAlmostEqual(many[2] / (many[1] + many[2]), 0.3)
        self.assertAlmostEqual(few[2] / (few[1] + few[2]), 0.3)

    def test_a_warning_worth_nothing_changes_nothing(self):
        self.assertAlmostEqual(float(ict.believes(0.2, True, np.array([1.0, 0, 0]), 0.3, 0.3, N)), 0.2)

    def test_the_more_he_trusts_it_the_more_a_warning_weighs(self):
        p = [float(ict.believes(0.1, True, ict.trust(N, k, 0.3), 0.35, 0.2, N)) for k in (0, 3, 6)]
        self.assertEqual(p, sorted(p))

    def test_silence_looks_like_nobody(self):
        """`none` stands for both, so there is one set of numbers for them."""
        self.assertNotIn("harm_silent", ict.run({}, 1))

    def test_every_life_gives_the_same_numbers(self):
        self.assertTrue(all(set(ict.run({}, s)) == set(ict.run({}, 1)) for s in range(2, 6)))

    def test_same_seed_same_result(self):
        self.assertEqual(ict.run({}, 5), ict.run({}, 5))


if __name__ == "__main__":
    unittest.main()
