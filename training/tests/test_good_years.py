import unittest

import numpy as np

from sims import another_event, good_years
from sims.good_years import ANY_TIME, COMPLETE, FOR_GOOD, NOTHING, ONE_YEAR

N = {**good_years.OURS, "until": 6, "years": 12, "ahead": 6}
STAY = np.zeros(another_event.SHAPE) + np.array([0.0, 1.0])      # leaving it always looks better
SAID = np.array([[1.0, 0.0]] * 8)
CALM = np.ones((2, 6))


def world(k=2000):
    return {"wide": np.full(k, 0.8), "lean": np.full(k, 1.0)}


def worth(year, good):
    """What keeping is worth: one more year, and for good."""
    w = np.full((2, 6, 8), -np.inf)
    for y in range(6):
        w[:, y, y + 1:7], w[:, y, 7] = year, good
    return w


class GoodYears(unittest.TestCase):
    def lives(self, keep, beyond=True, n=N, when=30, k=2000):
        return good_years.years_lived(np.random.default_rng(1), world(k), np.full(k, beyond), np.full((7, k), keep), n, STAY, when)

    def votes(self, question, w, k=3000, **more):
        n = {**N, **more.pop("n", {})}
        return good_years.votes(np.random.default_rng(2), np.ones(k, bool), question, n, w, CALM, SAID, **more)

    def test_the_fifth_spares_harm_when_it_comes_and_costs_when_it_doesnt(self):
        never = {**N, "elsewhere": 0.0, "comes": 0.0}
        self.assertLess(self.lives(True, n=never)["harm"].sum(0).mean(), self.lives(False, n=never)["harm"].sum(0).mean())
        self.assertGreater(self.lives(True, n=never, when=None)["net"].sum(0).mean(), self.lives(False, n=never, when=None)["net"].sum(0).mean())

    def test_the_question_decides_what_is_weighed(self):
        w = worth(1.0, -1.0)
        self.assertFalse(self.votes(FOR_GOOD, w)[0].any())
        self.assertTrue(self.votes(ONE_YEAR, w)[0][:6].all())
        self.assertTrue(self.votes(ANY_TIME, w)[0][:6].all())
        self.assertFalse(self.votes(ONE_YEAR, worth(-1.0, 1.0))[0].any())

    def test_what_is_given_up_stays_away_unless_it_can_be_rebuilt(self):
        w = worth(1.0, 1.0)
        w[:, 2] = -1.0
        self.assertFalse(self.votes(ONE_YEAR, w)[0][3:].any())
        self.assertTrue(self.votes(ONE_YEAR, w, n={"rebuild": 1})[0][3:6].all())

    def test_the_rules_hold_it_up(self):
        w = worth(-1.0, -1.0)
        w[:, 0] = 1.0
        plain, six, twice = (self.votes(FOR_GOOD, w, n={"until": 6}, rule=x)[0].sum(0) for x in (None, "six", "twice"))
        self.assertTrue((plain == 1).all() and (twice == 2).all() and (six == 6).all())
        mixed = worth(1.0, 1.0)
        mixed[0] = -1.0
        self.assertGreaterEqual(self.votes(FOR_GOOD, mixed, rule="twelve")[0].mean(), self.votes(FOR_GOOD, mixed)[0].mean())

    def test_those_who_were_there_leave_and_only_a_full_handover_changes_nothing(self):
        w = worth(1.0, 1.0)
        w[0] = -1.0
        stay = self.votes(FOR_GOOD, w, how=COMPLETE, n={"leave": 0.0})[0]
        np.testing.assert_array_equal(stay, self.votes(FOR_GOOD, w, how=COMPLETE)[0])
        lost, seen = self.votes(FOR_GOOD, w, how=NOTHING)[::2]
        self.assertAlmostEqual(seen[2], 0.85 ** 2, delta=0.02)
        self.assertTrue((stay != lost).any())

    def test_an_impression_counts_for_less_with_every_retelling(self):
        said = good_years.learned(np.random.default_rng(3), {**N, "earlier": 100000})
        self.assertTrue((np.diff(said[:, 0]) < 0).all() and said[-1, 0] > 0)

    def test_the_same_seed_gives_the_same_numbers(self):
        small = {"ours": {"worlds": 200, "until": 9, "years": 12}}
        self.assertEqual(good_years.run(small, 110050), good_years.run(small, 110050))


if __name__ == "__main__":
    unittest.main()
