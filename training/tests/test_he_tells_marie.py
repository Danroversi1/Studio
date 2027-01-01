import itertools
import unittest
from unittest import mock

import numpy as np

from sims import he_tells_marie as home
from sims.he_tells_marie import ACTS, BEFORE, OURS, SAYS, WAYS

WHERE = {"undo": False, "urgent": False, "seen": False}


class HeTellsMarieTest(unittest.TestCase):
    def setUp(self):
        self.he, self.marie = home.years(1, OURS)

    def week_by_week(self, way, truth, weeks=20, seen=False):
        return [(list(belief), due, said) for belief, due, said in
                itertools.islice(home.hears(way, truth, self.marie, seen, OURS), weeks)]

    def test_what_looks_the_same_to_her_is_the_same_to_her(self):
        """Half of a grave thing told as all of it, and all of a small thing."""
        for seen in (False, True):
            self.assertEqual(self.week_by_week("concealed", 2, seen=seen), self.week_by_week("full", 1, seen=seen))
            self.assertEqual(self.week_by_week("silent", 2, seen=seen), self.week_by_week("silent", 0, seen=seen))

    def test_until_he_speaks_late_is_silence(self):
        self.assertEqual(self.week_by_week("late", 2, OURS["later"]), self.week_by_week("silent", 2, OURS["later"]))

    def test_all_told_leaves_no_doubt_when_it_changes_everything(self):
        for way in ("late", "announced", "staged"):
            self.assertEqual(self.week_by_week(way, 2)[OURS["later"]][0], [0.0, 0.0, 1.0])

    def test_nobody_knows_when_we_stop_watching(self):
        """Her choices week by week are the same however long the story is played."""
        def choices(weeks):
            asked = []
            real = home.her_worth
            with mock.patch.object(home, "WEEKS", weeks), \
                    mock.patch.object(home, "her_worth", lambda *a: asked.append(real(*a)) or asked[-1]):
                home.tells("staged", 2, self.he, self.marie, n=OURS, **WHERE)
            return asked
        for short, long in zip(choices(4), choices(60), strict=False):
            self.assertTrue(np.array_equal(short, long))

    def test_and_playing_it_longer_changes_nothing_that_counts(self):
        full = home.tells("silent", 2, self.he, self.marie, n=OURS, **WHERE)[0]
        with mock.patch.object(home, "WEEKS", 600):
            longer = home.tells("silent", 2, self.he, self.marie, n=OURS, **WHERE)[0]
        for name, value in full.items():
            self.assertAlmostEqual(value, longer[name], places=3)

    def test_sure_that_nothing_touches_them_she_goes(self):
        worth = home.her_worth(np.array([1.0, 0, 0]), 0, self.marie, False, False, OURS)
        self.assertEqual(ACTS[worth.argmax()], "commit")
        self.assertAlmostEqual(worth[0], OURS["good"])

    def test_the_worth_of_waiting_by_hand(self):
        """Even odds of good and bad, he tells her tomorrow for sure, nothing else happens."""
        n = {**OURS, "gone_later": 0.0, "patience": 1.0}
        worth = home.her_worth(np.array([0.5, 0, 0.5]), 1, {**self.marie, "word": 1.0}, False, False, n)
        self.assertAlmostEqual(worth[3], 0.5 * n["good"] + 0.5 * n["own"])

    def test_bayes_by_hand(self):
        heard = np.ones((3, len(SAYS)))
        heard[2, SAYS.index("nothing")] = 6.0
        belief = home.after(np.array([0.5, 0.0, 0.5]), "nothing", {"heard": heard})
        self.assertAlmostEqual(belief[2], 0.6 / (0.2 + 0.6))

    def test_every_story_ends_in_one_way(self):
        for way in WAYS:
            t = home.tells(way, 2, self.he, self.marie, n=OURS, **WHERE)[0]
            found = 1 - t["commit"] - t["alone"] - t["gone"]
            self.assertGreaterEqual(found, -1e-9)
            self.assertLessEqual(found, 1.0)

    def test_what_she_starts_from(self):
        for chances in BEFORE.values():
            self.assertAlmostEqual(sum(chances), 1.0)

    def test_a_small_thing_has_no_half(self):
        a, b = (home.tells(way, 1, self.he, self.marie, n=OURS, **WHERE) for way in ("full", "concealed"))
        self.assertEqual(a[1], b[1])
        self.assertAlmostEqual(a[0]["his"], b[0]["his"])


if __name__ == "__main__":
    unittest.main()
