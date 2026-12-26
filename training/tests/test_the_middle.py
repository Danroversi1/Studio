import unittest

from sims import the_middle


def mean(metric, seeds=range(90000, 90015), **params):
    return sum(the_middle.run(params, seed)[metric] for seed in seeds) / len(seeds)


class TheMiddleTest(unittest.TestCase):
    def test_the_places_a_warning_is_lost_add_up_to_no_more_than_the_harm(self):
        for seed in range(90000, 90010):
            got = the_middle.run({}, seed)
            self.assertLessEqual(got["lost_source"] + got["lost_jacques"] + got["lost_armand"], got["harm"] + 1e-9)

    def test_a_jacques_who_passes_everything_on_loses_nothing(self):
        self.assertEqual(mean("lost_jacques", saves="passes"), 0)

    def test_a_johnny_who_refuses_never_takes_it_out(self):
        self.assertEqual(mean("took_out", asks=True, saves="refuses"), 0)
        self.assertGreater(mean("took_out", asks=True), 0)

    def test_nobody_is_asked_unless_jacques_asks(self):
        self.assertEqual(mean("took_out"), 0)

    def test_a_johnny_who_cares_speaks_up_more(self):
        self.assertGreater(mean("voiced", dial=["cares", 4.0]), mean("voiced", dial=["cares", 0.0]))

    def test_the_more_unwelcome_it_is_the_less_he_says(self):
        self.assertLess(mean("voiced", dial=["unwelcome", 4.0]), mean("voiced", dial=["unwelcome", 0.0]))


if __name__ == "__main__":
    unittest.main()
