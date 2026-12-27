import random
import unittest

from sims.angry_weeks import (
    HARDER,
    PAST,
    WEEKS,
    World,
    account,
    angers,
    answers,
    live,
    run,
    shuffled,
)


class AngryWeeksTest(unittest.TestCase):
    def test_anger_halves_in_four_weeks_and_stays_between_0_and_1(self):
        weeks = [level for seed in range(90000, 90100) for level in angers(seed)]
        self.assertTrue(all(0 <= level <= 1 for level in weeks))
        self.assertGreater(sum(level >= 0.5 for level in weeks) / len(weeks), 0.1)
        for seed in range(90000, 90020):
            for now, later in zip(angers(seed), angers(seed)[1:]):
                self.assertTrue(later == 1.0 or abs(later - now * 0.5**0.25) < 1e-12)

    def test_a_shuffled_copy_holds_the_same_weeks(self):
        weeks = angers(90001)
        self.assertEqual(sorted(shuffled(random.Random(1), weeks)), sorted(weeks))

    def test_an_angry_public_answers_more_often(self):
        self.assertAlmostEqual(answers(0.4, 1.0, {}) - answers(0.4, 0.0, {}), HARDER)
        self.assertEqual(answers(0.0, 1.0, {}), 1.0)

    def test_the_account_counted_by_hand(self):
        world, anger = World(90000), angers(90000)
        days = live(world, anger, {})
        by_hand = 0.0
        for day, busy, got in days:
            launch = 0.2 * (0.5 if got["checked"] else 1.0) if busy else 0.0
            by_hand -= (1 + launch) * got["used"] - 0.15 * got["checked"] - 0.10 * got["told"] - 11.0 * got["harm"]
            size = 1.0 if got["harm"] else 0.25 if got["bare"] and world.out[day] < 0.10 else 0.0
            by_hand += size * (28 * 0.15 + 5) * (0.5 - world.accepts + 0.25 * anger[(day - PAST) // 7])
        self.assertAlmostEqual(account(world, days, anger, {})["loss"], 1000 * by_hand / len(days))

    def test_controls(self):
        for seed in (90000, 90001, 90002):
            got = run({}, seed)
            self.assertEqual((got["calm_changes"], got["leaks"]), (0.0, 0.0))
        self.assertEqual(len(angers(90000)), WEEKS)


if __name__ == "__main__":
    unittest.main()
