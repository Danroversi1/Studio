import random
import unittest

from sims import people_change as change

KNOWS = [0.7, 0.2]


class PeopleChangeTest(unittest.TestCase):
    def test_the_first_surprise_tells_nothing_apart(self):
        """An odd day and a lasting change: up to and including the time after the first surprise he expects the same."""
        acts = [0.7, 0.2]
        rows = {}
        for name in ("odd_day", "changed"):
            rows[name] = change.meets(random.Random(3), change.course(name, 0, acts))
        upto = change.WHEN + 1
        self.assertEqual(rows["odd_day"][:upto], rows["changed"][:upto])
        for way in change.WAYS:
            setting = change.SETTINGS[way][4 if way != "never" else 0]
            one, other = (change.forecasts(way, setting, KNOWS, (21, 30), rows[name], 0.8) for name in rows)
            self.assertEqual(one[:upto + 1], other[:upto + 1])

    def test_never_sticks_to_what_he_knew(self):
        f = change.forecasts("never", 0.0, KNOWS, (21, 30), [False] * 40, 0.8)
        self.assertAlmostEqual(f[0], 0.7, delta=0.01)
        self.assertEqual(f[0], f[-1])

    def test_noticing_by_hand(self):
        """Sure that it is his reading, 0.5 against 0.1, chance of change 0.1 each time. One step: 0.9 x 0.5 + 0.1 x 0.1."""
        f = change.forecasts("notices", (0.1, 0.0), [0.5, 0.1], (0, 0), [True], 1.0 - 1e-12)
        self.assertAlmostEqual(f[0], 0.46, places=6)

    def test_everybody_but_never_comes_round_in_the_end(self):
        settings = {"calendar": 0.05, "fades": 0.8, "resets": 3, "weighs": (3.0, 0.9), "notices": (0.01, 0.05)}
        for way, setting in settings.items():
            f = change.forecasts(way, setting, KNOWS, (21, 30), [False] * 40, 0.8)
            self.assertLess(f[-1], 0.5, way)

    def test_old_times_are_spread(self):
        """Ten old times, five of them yes: the last five hold two or three."""
        order = change.spread(5, 10)
        self.assertEqual(sorted(order), list(range(10)))
        self.assertIn(sum(i < 5 for i in order[5:]), (2, 3))

    def test_same_seed_same_result(self):
        few = {"ours": {"people": 4}}
        self.assertEqual(change.run(few, 5), change.run(few, 5))


if __name__ == "__main__":
    unittest.main()
