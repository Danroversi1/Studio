import unittest

from sims import good_word

N = good_word.NUMBERS


def rows(*plan):
    """(gives his word, she says yes, he would turn up) for each invitation."""
    row = {"center": 0.0, "good": [0.1, 0.1], "test": True}
    return [(row, 0.0 if word else 0.99, 0.0 if yes else 1.0, 0.0 if came else 0.99) for word, yes, came in plan]


class GoodWordTest(unittest.TestCase):
    def records(self, *plan):
        return [step[2] for step in good_word.live(rows(*plan), 0.5, "hollow", N, lambda kind, record: 0.5)]

    def test_she_learns_only_from_evenings_she_accepted(self):
        self.assertEqual(self.records((True, False, False), (True, True, True)), [(0, 0, 0, 0)] * 2)

    def test_his_word_and_ordinary_invitations_are_recorded_apart(self):
        found = self.records((True, True, False), (False, True, True), (False, True, True))
        self.assertEqual(found[1], (0, 0, 0, 1))
        self.assertEqual(found[2], (1, 0, 0, 1))

    def test_only_an_honest_word_changes_whether_he_comes(self):
        plan = [(rows((True, True, True))[0][0], 0.0, 0.0, 0.7)]
        came = {case: next(good_word.live(plan, 0.5, case, N, lambda k, r: 0.5))[5] for case in good_word.CASES}
        self.assertEqual(came, {"honest": True, "hollow": False})

    def test_a_dial_changes_one_number(self):
        self.assertEqual(good_word.numbers(["gives_word", 0.1]), {**N, "gives_word": 0.1})


if __name__ == "__main__":
    unittest.main()
