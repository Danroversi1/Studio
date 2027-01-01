import random
import unittest
from itertools import pairwise

from sims import the_moment
from sims.lab_env import Lab as Old
from sims.mood_lab import Lab
from sims.the_moment import PEOPLE, Story, mood


def mean(metric, seeds=range(90000, 90060), **params):
    return sum(the_moment.run(params, seed)[metric] for seed in seeds) / len(seeds)


class MoodLabTest(unittest.TestCase):
    def test_with_no_mood_or_no_feeling_it_is_the_old_lab(self):
        for moods, feel in ((None, 0.5), (dict.fromkeys(PEOPLE, 0.8), 0.0), (dict.fromkeys(PEOPLE, 0.0), 0.5)):
            for seed in range(90000, 90005):
                story = Story(seed, the_moment.LASTS)
                old, new = Old(story.n), Lab(story.n)
                for day, row in enumerate(story.rows):
                    push = 3.33 if day % 28 < 7 else 1.0
                    self.assertEqual(old.finding(row, push), new.finding(row, push, moods, feel))

    def test_a_mood_stays_between_fear_and_euphoria_and_drifts(self):
        steps = mood(random.Random(1), 2000)
        self.assertTrue(all(-1 < m < 1 for m in steps))
        same = sum((a > 0) == (b > 0) for a, b in pairwise(steps)) / 1999
        self.assertGreater(same, 0.75)

    def test_nobody_feels_anything_in_the_flat_world(self):
        self.assertEqual(mean("harm", arm="flat"), mean("harm", arm="shared", feel=0.0))

    def test_another_mood_changes_the_counting_and_not_the_story(self):
        self.assertAlmostEqual(mean("harm", arm="shared"), mean("harm", arm="another"))

    def test_hot_weeks_do_more_harm(self):
        self.assertGreater(mean("harm_hotter", arm="shared"), 0)

    def test_comparisons_add_up(self):
        got = the_moment.run({"arm": "shared"}, 90003)
        self.assertAlmostEqual(got["harm_together"], got["harm_launch_in_hot"] - got["harm_launch_in_cold"])


if __name__ == "__main__":
    unittest.main()
