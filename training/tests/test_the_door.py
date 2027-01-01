import unittest

import numpy as np

from sims import the_door
from sims.the_door import GRID, HONEST, USUAL

N = {**the_door.OURS, "worlds": 300, "practice": 100}
KNOWN = {"middle": np.log(0.05), "spread": 0.6, "noise": 0.5}


class TheDoor(unittest.TestCase):
    def day(self, limit=0.05, k=400, speed="long", n=N, test=None, **how):
        rng = np.random.default_rng(1)
        places = np.full(k, np.log(limit))
        belief = the_door.before(rng, KNOWN["middle"], 0.6, k, KNOWN, n)[1]
        if test:
            belief = the_door.tried(places, belief, test)
        return the_door.day(rng, places, belief, n[speed], **{"risk": (0.02, 0.01), **how}, known=KNOWN, n=n)

    def test_a_shut_door_never_breaks_it_and_lets_nobody_in(self):
        r = self.day(fixed=0.0)
        self.assertEqual((r["falls"], r["guests"], r["after"]), (0, 0, 0))
        self.assertGreater(r["refused"], 3)

    def test_it_gives_way_exactly_above_its_limit(self):
        self.assertEqual(self.day(limit=0.05, fixed=0.049)["falls"], 0)
        self.assertEqual(self.day(limit=0.05, fixed=0.051)["falls"], 100)

    def test_when_it_gives_way_its_own_people_die_too(self):
        self.assertGreater(self.day(limit=0.01, fixed=0.05)["own"], self.day(limit=0.06, fixed=0.05)["own"])

    def test_nobody_is_counted_twice(self):
        for fixed in (0.0, 0.03, 0.08):
            self.assertLess(self.day(fixed=fixed)["deaths"], 100 * (N["fragile"] + N["own"]) + 1e-9)

    def test_menders_inside_shorten_it(self):
        r = [self.day(limit=0.3, fixed=x, first="menders") for x in (0.0, 0.04)]
        self.assertLess(r[1]["cost"] - r[1]["deaths"], r[0]["cost"] - r[0]["deaths"])

    def test_a_test_finds_the_limit_and_one_that_stops_early_only_a_lower_bound(self):
        belief = np.full((1, len(GRID)), 1 / len(GRID))
        size = np.exp(GRID)
        found = the_door.tried(np.log([0.045]), belief, 0.08)[0]
        self.assertTrue((size[found > 0] >= 0.04 - 1e-9).all() and (size[found > 0] < 0.05).all())
        partly = the_door.tried(np.log([0.2]), belief, 0.04)[0]
        self.assertTrue((size[partly > 0] >= 0.04 - 1e-9).all() and (partly[size > 0.3] > 0).all())

    def test_an_old_test_says_nothing_in_the_end_and_places_stay_as_different(self):
        rng = np.random.default_rng(2)
        limit, belief = the_door.before(rng, KNOWN["middle"], 0.6, 20000, KNOWN, {**N, "changes": 5.0}, test=0.08, years=6)
        plain = the_door.before(rng, KNOWN["middle"], 0.6, 1, KNOWN, N)[1][0]
        self.assertLess(np.abs(belief[0] - plain).max(), 0.002)
        self.assertAlmostEqual(limit.std(), 0.6, delta=0.02)

    def test_readings_that_show_the_usual_dont_depend_on_the_limit(self):
        low, high = (self.day(limit=x, readings=USUAL, risk=(0.001, 0.001), n={**N, "weeks": 1})["let_in"] for x in (0.03, 0.3))
        self.assertAlmostEqual(low, high, delta=1e-9)
        self.assertGreater(self.day(limit=0.02, readings=USUAL)["falls"], self.day(limit=0.02, readings=HONEST)["falls"])

    def test_who_is_sure_that_the_readings_say_nothing_ignores_them(self):
        a, b = (self.day(limit=0.2, readings=x, doubt=1.0, risk=(0.05, 0.01)) for x in (HONEST, USUAL))
        self.assertEqual(a, b)

    def test_the_same_seed_gives_the_same_numbers(self):
        small = {"ours": {"worlds": 60, "practice": 30, "weeks": 12}}
        self.assertEqual(the_door.run(small, 110050), the_door.run(small, 110050))


if __name__ == "__main__":
    unittest.main()
