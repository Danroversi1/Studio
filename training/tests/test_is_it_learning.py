import unittest

from sims import is_it_learning
from sims.armand_learns import SIZE, Story
from sims.is_it_learning import inside, learns


class SamePool:
    def map(self, act, jobs, chunksize=1):
        return map(act, jobs)


class IsItLearningTest(unittest.TestCase):
    def test_he_starts_knowing_nothing_and_a_scrambled_reward_teaches_something_else(self):
        saved = is_it_learning.STEPS, is_it_learning.TRIES, is_it_learning.BATCH
        is_it_learning.STEPS, is_it_learning.TRIES, is_it_learning.BATCH = 1, 8, 2
        try:
            is_it_learning._load([Story(seed) for seed in (90000, 90001)])
            real, again, scrambled = (learns(SamePool(), reward, 0, 2) for reward in ("real", "real", "scrambled"))
        finally:
            is_it_learning.STEPS, is_it_learning.TRIES, is_it_learning.BATCH = saved
        self.assertEqual(real[0], [0.0] * SIZE)
        self.assertEqual(real, again)
        self.assertEqual(scrambled[0], real[0])
        self.assertNotEqual(scrambled[1], real[1])

    def test_with_learning_off_no_value_moves(self):
        self.assertEqual(inside(Story(90000), {"learns": 0.0})["silence_pays"], 0.0)
        self.assertNotEqual(inside(Story(90000), {})["silence_pays"], 0.0)


if __name__ == "__main__":
    unittest.main()
