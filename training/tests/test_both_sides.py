import unittest

from sims import big_evenings, his_side

LEARNED = {"plain": [0.0] * 5, "word": [0.0] * 5}


def rows(*plan):
    """(her answer draw, his turning up draw). A low draw means yes, or that he comes."""
    row = {"center": 0.0, "good": [0.1, 0.1], "test": True}
    return [(row, 0.99, answer, came) for answer, came in plan]


class BigEveningsTest(unittest.TestCase):
    def test_every_johnny_is_there_equally_often(self):
        n = big_evenings.NUMBERS
        for own in (0.02, 0.3, 0.5, 0.8, 0.99):
            for johnny in ("even", "saves", "fails"):
                big, other = big_evenings.keeps(johnny, own, n)
                self.assertAlmostEqual(n["how_many"] * big + (1 - n["how_many"]) * other, own)
                self.assertTrue(-1e-9 <= big <= 1 + 1e-9 and 0 <= other <= 1)

    def test_a_missed_big_evening_hurts_by_its_weight(self):
        plan = rows((0.0, 0.99))
        big, small = (big_evenings.play(plan, [0.0], 0.5, "hollow", big_evenings.NUMBERS, johnny, LEARNED)["hurt"]
                      for johnny in ("even", "small"))
        self.assertAlmostEqual(big, 3 * small)


class HisSideTest(unittest.TestCase):
    def play(self, johnny, plan):
        return his_side.play(rows(*plan), 0.2, his_side.NUMBERS, johnny, "bad", "remembers", LEARNED)

    def test_a_no_wears_on_him_unless_he_is_steady(self):
        noes = [(0.99, 0.5)] * 8
        self.assertEqual(self.play("steady", noes)["commitment"], 100)
        self.assertLess(self.play("personal", noes)["commitment"], 100)

    def test_he_shrugs_off_a_no_that_was_not_about_him(self):
        # At 0.99 she would have said no even if she believed him.
        self.assertEqual(self.play("knows_why", [(0.99, 0.5)] * 8)["commitment"], 100)


if __name__ == "__main__":
    unittest.main()
