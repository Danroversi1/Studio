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


if __name__ == "__main__":
    unittest.main()
