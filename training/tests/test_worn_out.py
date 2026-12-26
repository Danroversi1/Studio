import unittest

from sims import amends, worn_out


class WornOutTest(unittest.TestCase):
    def test_apologies_start_strong_wear_out_and_come_back(self):
        memory = worn_out.Apologies(2.0)
        self.assertAlmostEqual(memory.force(), 1)
        for _ in range(4):
            memory.add(True, False)
        worn = memory.force()
        self.assertLess(worn, 0.2)
        for _ in range(4):
            memory.add(True, True)
        self.assertGreater(memory.force(), worn)

    def test_an_apology_means_nothing_if_he_always_comes_anyway(self):
        memory = worn_out.Apologies(2.0)
        for _ in range(9):
            memory.add(False, True)
            memory.add(True, False)
        self.assertEqual(memory.force(), 0)

    def test_a_marie_who_forgets_is_the_marie_of_round_35(self):
        row = {"center": 0.0, "good": [0.1, 0.2], "test": True}
        rows = [(row, i % 3 / 3, 0.0, 0.99 if i % 2 else 0.1) for i in range(12)]
        learned = {"plain": [0.0] * 5, "word": [0.0] * 5}
        for johnny in ("none", "words", "change"):
            old = amends.play(rows, [0.0] * 12, 0.4, "hollow", amends.NUMBERS, johnny, "ready", learned)
            new = worn_out.play(rows, [0.0] * 12, 0.4, "hollow", worn_out.NUMBERS, johnny, False, learned)
            for metric in ("marie_value", "johnny_value", "words_in_faith"):
                self.assertAlmostEqual(old[metric], new[metric])


if __name__ == "__main__":
    unittest.main()
