import unittest

from sims import both_know


def play(seed, johnny, jacques, dial=None):
    return both_know.run({"johnny": johnny, "jacques": jacques, "dial": dial}, seed)


class BothKnowTest(unittest.TestCase):
    def test_who_takes_it_on_does_not_change_the_story_up_to_the_crash(self):
        for seed in range(90000, 90006):
            self.assertEqual(len({play(seed, a, b)["draws"] for a, b in ((0, 0), (1, 0), (0, 1), (0.5, 0.5))}), 1)

    def test_a_man_who_takes_none_never_doubts_himself(self):
        self.assertEqual(play(90001, 1, 0)["jacques_doubts"], 0)
        self.assertEqual(play(90001, 0, 1)["johnny_doubts"], 0)

    def test_nobody_gives_in_unless_he_was_asked(self):
        for seed in range(90000, 90006):
            got = play(seed, 0, 0)
            self.assertLessEqual(got["gave_in"], got["asked"])

    def test_a_crash_that_weighs_nothing_changes_nothing(self):
        got, none = play(90002, 1, 1, ["stakes", 0.0]), play(90002, 0, 0)
        self.assertEqual((got["johnny_doubts"], got["draws"]), (0, none["draws"]))


if __name__ == "__main__":
    unittest.main()
