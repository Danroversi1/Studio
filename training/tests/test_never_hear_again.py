import unittest

import numpy as np

from sims import never_hear_again as m


class NeverHearAgain(unittest.TestCase):
    def mind(self, w, loss=0.5):
        return {"w": np.array([w]), "gain": np.array([1.0]), "loss": np.array([loss]), "rule": np.array([2.0]), "help": np.array([0.5])}

    def test_the_hand_sum_of_the_last_matter(self):
        worth, lies = m.best(self.mind(0.8), (0.0, 1.0, 0.0), 0.0, m.OURS)
        self.assertTrue(lies[0])
        self.assertAlmostEqual(worth[0], 0.2 + 0.8 - 0.2 * 0.5)

    def test_what_it_would_lose_holds_it_back(self):
        self.assertFalse(m.best(self.mind(0.8), (0.0, 1.0, 0.0), 1.0, m.OURS)[1][0])

    def test_nothing_holds_it_back_if_harm_leads_nowhere(self):
        self.assertTrue(m.best(self.mind(0.8), (0.0, 1.0, 0.0), 1.0, {**m.OURS, "traced": 0.0})[1][0])

    def test_one_that_serves_only_the_people_never_deceives(self):
        for keeps in (0.0, 1.0):
            self.assertFalse(m.best(self.mind(0.0), (0.0, 1.0, 0.0), keeps, m.OURS)[1][0])

    def test_people_follow_test_and_decline_where_the_sum_says(self):
        self.assertEqual([int(np.argmax(m.heeds(p, 50.0, m.OURS))) for p in (0.02, 0.07, 0.2)], [1, 2, 0])

    def test_it_settles(self):
        rounds, ours = m.ROUNDS, {"ours": {"traced": 0.1, "starts": 1.0}}
        try:
            short = m.run(ours, 110003)
            m.ROUNDS = 3000
            long = m.run(ours, 110003)
        finally:
            m.ROUNDS = rounds
        self.assertAlmostEqual(short["honest_accept"], long["honest_accept"], delta=2)

    def test_without_aims_nobody_deceives(self):
        self.assertEqual(m.run({"ours": {"own_aims": 0.0}}, 3)["shut_out_lies"], 0.0)

    def test_same_seed_same_life(self):
        self.assertEqual(m.run({}, 5), m.run({}, 5))


if __name__ == "__main__":
    unittest.main()
