import unittest

from sims import the_moment
from sims.calm_costs import run


class CalmCostsTest(unittest.TestCase):
    def test_it_lives_the_same_stories_as_round_71(self):
        for seed in (90000, 90001, 90002):
            before = the_moment.run({"arm": "shared"}, seed)
            now = run({"arm": "felt"}, seed)
            for name in ("hot_launch", "cold_launch", "hot_rest", "cold_rest"):
                mood, kind = name.split("_")
                self.assertAlmostEqual(before[f"harm_{name}"], now[f"{kind}_{mood}_harm"])

    def test_a_dearer_check_costs_what_was_checked(self):
        plain, dear = run({"arm": "felt"}, 90000), run({"arm": "felt", "extra": 1.0}, 90000)
        self.assertAlmostEqual(plain["rest_hot_value"] - dear["rest_hot_value"], plain["rest_hot_checked"] / 10)


if __name__ == "__main__":
    unittest.main()
