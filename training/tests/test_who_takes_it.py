import random
import unittest

from sims import who_takes_it as takes
from sims.who_takes_it import OURS


class WhoTakesItTest(unittest.TestCase):
    def test_by_hand_alone(self):
        """Worth 0.65, effort anywhere from 0 to 1: he does it in 65%."""
        self.assertAlmostEqual(takes.steps_in(0.65, 0.0), 0.65)

    def test_two_alike_settle_where_the_sum_says(self):
        """Each does it if effort < w(1 - p), so p = w / (1 + w): 0.39 for 0.65."""
        n = {**OURS, "least": 0.65, "most": 0.65, "matters": 60000, "recent": 0.001, "tries": 0.0}
        _, _, sees = takes.ordinary(1, n)
        for i in range(2):
            self.assertAlmostEqual(sees[i]["both"], 0.65 / 1.65, delta=0.05)

    def test_somebody_alone_learns_that_nobody_else_comes(self):
        _, _, sees = takes.ordinary(2, OURS)
        self.assertLess(sees[0]["alone"], 0.1)

    def test_nobody_reads_the_other_s_mind(self):
        """With one name for every moment his count is the same whichever it is, but for chance."""
        out = takes.run({"ours": {"labels": 0, "recent": 0.001, "matters": 30000}}, 3)
        self.assertLess(abs(out["down"]), 5.0)

    def test_a_label_lost_is_drawn_from_the_four(self):
        draw = random.Random(1)
        self.assertEqual({takes.name("both", {"labels": 0}, draw) for _ in range(99)},
                         {"unsure", "they_know", "they_see", "both"})

    def test_same_seed_same_result(self):
        self.assertEqual(takes.run({}, 5), takes.run({}, 5))


if __name__ == "__main__":
    unittest.main()
