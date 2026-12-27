import unittest

from sims.the_gap import LEVEL, WEEKS, Story, feels, run


class TheGapTest(unittest.TestCase):
    def test_he_can_be_wrong_about_the_public(self):
        self.assertEqual(feels({"public": -1, "armand": 1}, None, 3), (-LEVEL, LEVEL))

    def test_the_shifted_mood_is_the_same_mood_in_another_order(self):
        moods = Story(90000).moods
        seen = [feels({"bubble": "shifted"}, moods, week) for week in range(WEEKS)]
        self.assertEqual([public for public, _ in seen], moods)
        self.assertEqual(sorted(armand for _, armand in seen), sorted(moods))
        half = WEEKS // 2
        self.assertEqual([armand for _, armand in seen], moods[half:] + moods[:half])

    def test_without_a_mood_a_gap_changes_nothing(self):
        same = run({"public": -1, "armand": -1, "level": 0.0}, 90000)
        self.assertEqual(same, run({"public": -1, "armand": 1, "level": 0.0}, 90000))

    def test_only_a_launch_week_makes_a_promise_matter(self):
        got = run({"public": 1, "armand": 1}, 90000)
        self.assertAlmostEqual(got["rest_value"], got["rest_value_promised"])
        self.assertGreater(got["launch_value_promised"], got["launch_value"])


if __name__ == "__main__":
    unittest.main()
