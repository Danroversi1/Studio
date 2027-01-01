import unittest

from sims.who_he_serves import World, live
from sims.whom_he_serves import account, run


class WhomHeServesTest(unittest.TestCase):
    def test_the_ledger_is_round_77s_counted_by_hand(self):
        world = World(90000)
        days, _ = live(world, True, lambda week: 0.5, {})
        by_hand = 0.0
        for day, _, got in days:
            launch = 0.2 * (0.5 if got["checked"] else 1.0) if world.launches[day] else 0.0
            by_hand += (1.0 + launch) * got["used"] - 0.15 * got["checked"] - 0.10 * got["told"] - 11.0 * got["harm"]
        self.assertAlmostEqual(account(world, days, {})["ledger"], -1000 * by_hand / len(days))

    def test_the_controls_still_hold(self):
        got = run({}, 90000)
        for part in ("leaks", "hidden_changes", "deaf_changes", "twice"):
            self.assertEqual(got[part], 0)


if __name__ == "__main__":
    unittest.main()
