import random
import unittest

from sims import tiny_slip
from sims.tiny_slip import LINES, OURS, day, learn


class TinySlipTest(unittest.TestCase):
    def test_a_man_without_worry_looks_at_nothing(self):
        self.assertEqual(day(random.Random(1), [0.0, 0.0], OURS)[0], 0)

    def test_a_worried_man_fills_his_day_and_no_more(self):
        self.assertEqual(day(random.Random(1), [500.0, 500.0], OURS)[0], OURS["room"])

    def test_he_looks_first_where_he_worries_most(self):
        rng = random.Random(2)
        for _ in range(200):
            _, heavy, seen, _ = day(rng, [2.5, 500.0], OURS)
            self.assertEqual(heavy, seen)

    def test_worry_fades_when_nothing_happens(self):
        worry = [10.0, 10.0]
        for _ in range(300):
            learn(worry, [0, 0], OURS)
        self.assertLess(max(worry), 0.1)

    def test_the_story_before_the_catastrophe_is_the_same_for_everybody(self):
        rows = [tiny_slip.run({"way": way}, 90003) for way in ("fades", "shame", "guilt", "both")]
        self.assertEqual(len({(row["until"], row["looked_before"]) for row in rows}), 1)

    def test_no_day_has_more_than_all_lines(self):
        looked, heavy, _, _ = day(random.Random(3), [9.0, 9.0], {**OURS, "room": 99, "hangs": 1.0})
        self.assertEqual((looked, heavy), (LINES, LINES))


if __name__ == "__main__":
    unittest.main()
