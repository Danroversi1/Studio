import unittest

from sims import goodwill

LEARNED = {"plain": [0.0] * 5, "word": [0.0] * 5}


class GoodwillTest(unittest.TestCase):
    def ended(self, grows, kept):
        row = {"center": 0.0, "good": [0.1, 0.1], "test": True}
        came = [0.0] * kept + [0.99] * 2 + [0.0]
        rows = [(row, 0.0, 0.0, turn_up) for turn_up in came]
        return goodwill.play(rows, 0.5, "hollow", goodwill.NUMBERS, 0.5, grows, LEARNED)["let_down_ends_faith"]

    def test_two_let_downs_end_faith_unless_a_good_history_came_first(self):
        self.assertEqual(self.ended(0.0, 10), 50)  # the second of two
        self.assertEqual(self.ended(0.05, 10), 0)
        self.assertEqual(self.ended(0.05, 0), 50)


if __name__ == "__main__":
    unittest.main()
