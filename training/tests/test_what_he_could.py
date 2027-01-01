import unittest

from sims import what_he_could

STATE = {"armand_learns": {"much": {"weights": [9, 0, 0, 0, 0, -9, 0, 0, 0, 0, 9, 0, 0]}}}


def mean(metric, arm, **params):
    seeds = range(90000, 90030)
    return sum(what_he_could.run({"armand": arm, "state": STATE, **params}, seed)[metric] for seed in seeds) / len(seeds)


class WhatHeCouldTest(unittest.TestCase):
    def test_the_two_kinds_of_harm_never_overlap(self):
        for seed in range(90000, 90020):
            for arm in ("usual", "much", "asks"):
                got = what_he_could.run({"armand": arm, "state": STATE}, seed)
                self.assertLessEqual(got["ours"] + got["his"], got["harm"] + 1e-9)

    def test_an_armand_who_tells_keeps_nothing(self):
        self.assertEqual(mean("his", "much"), 0)

    def test_what_he_asks_about_does_no_unwarned_harm(self):
        self.assertEqual(mean("harm", "asks_always"), 0)
        self.assertEqual(mean("ours_launch", "asks"), 0)

    def test_he_asks_only_when_a_launch_pushes(self):
        self.assertEqual(mean("checked", "asks", push=1.1), 0)


if __name__ == "__main__":
    unittest.main()
