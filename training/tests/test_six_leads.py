"""The world of six: with three people and a given willingness it is round 141 again."""

import unittest

import numpy as np

from sims import a_season as old
from sims import six_leads as z


class SameAsBefore(unittest.TestCase):
    def test_round_141_to_the_last_digit(self):
        n = {**old.OURS, "stretches": 3}
        w = old.worlds(range(114000, 114030), n)
        start = old.brought(w, n, 1)
        for ways, shift in ((["learning"] * 3, 0.0), (["frozen", "learning", "rule"], -0.5), (["learning", "knowing", "frozen"], 0.0)):
            t, ended, minds, _ = old.season(w, n, start, ways, shift)
            new = z.as_before(w, n, start, ways, shift)
            for key in t:
                np.testing.assert_array_equal(t[key], new["t"][key], key)
            np.testing.assert_array_equal(ended, new["ended"])
            np.testing.assert_array_equal(minds[0], new["minds"][0])


class NobodyKnowsTooMuch(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.n = {**z.OURS, "cast": "leads", "stretches": 2, "teachers": 10}
        cls.w, *cls.start = z.ready(range(114100, 114120), cls.n, 1)
        cls.all = ["learning"] * 6
        cls.out = z.season(cls.w, cls.n, cls.start, cls.all, changed=z.notes)
        cls.first = cls.start[0]["day"]

    def test_clean_season_has_no_breach(self):
        self.assertEqual(z.unwitnessed(self.out, self.start, "leads"), 0)
        self.assertEqual(z.hours_twice(self.w, self.out, "leads"), 0)

    def test_an_answer_somebody_never_got_is_found(self):
        b, s = (x.copy() for x in self.out["minds"])
        b[3, 1, 0] += 1e-9
        self.assertEqual(z.unwitnessed({**self.out, "minds": (b, s)}, self.start, "leads"), 1)

    def test_an_hour_too_many_is_found(self):
        none = {**self.w, "free": np.zeros_like(self.w["free"])}
        self.assertGreater(z.hours_twice(none, self.out, "leads"), 0)

    def test_news_before_it_arrives_is_found(self):
        fewer = {**self.w, "free": self.w["free"].copy()}
        fewer["free"][:, 0, self.first + 10] = 0
        other = z.season(fewer, self.n, self.start, self.all, changed=z.notes)
        self.assertEqual(z.too_early(self.out, other, self.first, "leads", 0), 0)
        other["seen"][3][5, 4, 0] += 1            # Jacques changes on the fourth day, before anything happened
        self.assertEqual(z.too_early(self.out, other, self.first, "leads", 0), 1)

    def test_saved_and_opened_goes_on_the_same(self):
        half = z.live(self.w, self.n, self.start[0], self.start[1], self.all, self.first + 40, self.start[2], new_until=self.first + 90)
        state, minds = z.opened(z.saved(half["state"], half["minds"]))
        rest = z.live(self.w, self.n, state, minds, self.all, self.first + 150, self.start[2], new_until=self.first + 90)
        np.testing.assert_array_equal(rest["minds"][0], self.out["minds"][0])


if __name__ == "__main__":
    unittest.main()
