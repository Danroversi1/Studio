import unittest

from sims import the_world

SEEDS = range(90000, 90100)


def runs(**arm):
    return [the_world.run(arm, seed) for seed in SEEDS]


class TheWorldTest(unittest.TestCase):
    def test_marie_hears_it_one_way_or_never(self):
        for got in runs():
            self.assertLessEqual(got["marie_from_johnny"] + got["marie_from_air"] + got["marie_never"], 100)

    def test_with_no_broadcast_nobody_hears_it_on_air(self):
        for got in runs(airs=False):
            self.assertEqual((got["marie_from_air"], got["armand_from_air"], got["aired"]), (0, 0, 0))

    def test_a_director_who_knows_the_origins_never_acts_on_one_source(self):
        self.assertEqual(sum(got["acted_on_one_source"] for got in runs()), 0)
        self.assertGreater(sum(got["acted_on_one_source"] for got in runs(traces=False)), 0)

    def test_tracing_changes_nothing_for_marie(self):
        self.assertEqual([got["marie_day"] for got in runs()], [got["marie_day"] for got in runs(traces=False)])

    def test_if_johnny_opens_up_to_nobody_it_never_airs(self):
        self.assertEqual(sum(got["aired"] for got in runs(dial=["opens", 0.0])), 0)


if __name__ == "__main__":
    unittest.main()
