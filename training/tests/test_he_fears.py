import random
import unittest

from sims import he_fears, world_env
from tests.test_world_env import start

# Telling is easy here, keeping it is not, and in every story she hears it anyway.
EASY = [{"kept": [0.8, 0.9, 0.5], "told": [None, 0.2, 0.0]}]


def life(learns, stories=EASY, **ours):
    return he_fears.practise(stories, random.Random(1), learns, {**he_fears.OURS, **ours})


class HeFearsTest(unittest.TestCase):
    def test_a_fear_he_never_tests_stays_as_it_was(self):
        told, telling, _, first = life("telling")
        self.assertEqual((told, telling, first), (False, 1.5, None))

    def test_without_fear_he_tells_and_goes_on_telling(self):
        told, telling, _, first = life("telling", fears=0.3)
        self.assertTrue(told)
        self.assertEqual(first, 1)
        self.assertLess(telling, 0.21)

    def test_being_found_out_corrects_the_fear_only_if_it_counts(self):
        self.assertTrue(life("found_out")[0])
        self.assertFalse(life("telling")[0])

    def test_a_push_makes_him_tell_in_that_story(self):
        self.assertEqual(life("once")[3], he_fears.PUSHED)

    def test_what_he_felt_is_split_at_the_day_she_knows(self):
        world = world_env.World(start(1))
        he_fears.lived(world, he_fears.talks(world, True, random.Random(0)))
        before, after, share = he_fears.felt(world)
        self.assertIsNone(before)
        self.assertGreater(after, 0)
        self.assertEqual(share, 0)


if __name__ == "__main__":
    unittest.main()
