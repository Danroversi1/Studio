import unittest

import numpy as np

from sims import wrong_before as m


class WrongBefore(unittest.TestCase):
    def setUp(self):
        self.rng = np.random.default_rng(1)

    def test_a_failed_page_tells_of_things_beyond_everybody(self):
        d = m.deal(self.rng, 60000, m.OURS)
        self.assertAlmostEqual(d["beyond"].mean(), 0.18 / (0.18 + 0.175), delta=0.01)

    def test_an_approved_one_does_so_even_more(self):
        d = m.deal(self.rng, 60000, m.OURS, "ilya")
        self.assertTrue(d["by_ilya"].all())
        self.assertAlmostEqual(d["beyond"].mean(), 0.18 * 0.9 / (0.18 * 0.9 + 0.175 * 0.25), delta=0.01)

    def test_a_good_reader_sees_ordinary_faults_and_nobody_the_others(self):
        many = np.ones(50000, bool)
        self.assertAlmostEqual(m.looks_wrong(self.rng, ~many, many, many, m.OURS).mean(), 0.9, delta=0.01)
        self.assertAlmostEqual(m.looks_wrong(self.rng, many, many, many, m.OURS).mean(), 0.1, delta=0.01)

    def test_mr_x_hears_nothing_if_nobody_warned_or_ilya_keeps_quiet(self):
        d = {"warned": np.array([True, True, True, False]), "wrong": np.array([False, True, True, True])}
        self.assertEqual(m.says(d, np.array([True, True, False, True])).tolist(), [1, 2, 0, 0])

    def test_a_wrong_warning_costs_him_whatever_mr_x_does(self):
        d = {"harmful": np.array([False, False, True])}
        hurt, price = m.cost(d, np.array([True, False, True]), np.array([False, True, True]), m.OURS)
        self.assertEqual(price.tolist(), [1.0, 0.0, 5.0])
        self.assertEqual(hurt.tolist(), [0.0, 0.0, 1.0])

    def test_a_message_weighs_what_it_was_worth(self):
        d = {"harmful": np.array([True] * 30 + [False] * 10)}
        w = m.weigh(d, np.ones(40, int), 1.0, np.ones(40, bool))
        self.assertAlmostEqual(w[1], 30.5 / 10.5)

    def test_if_readers_are_all_alike_there_is_no_blame(self):
        r = m.run({"ours": {"reads": 0.75, "reads_poor": 0.75}}, 110002)
        self.assertAlmostEqual(r["blame"], 0, delta=3)

    def test_same_seed_same_life(self):
        self.assertEqual(m.run({}, 110003), m.run({}, 110003))


if __name__ == "__main__":
    unittest.main()
