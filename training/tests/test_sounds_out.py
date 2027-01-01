import unittest

from sims import sounds_out, world_env
from tests.test_world_env import start


def played(seed, way, **ours):
    world = world_env.World(start(seed))
    return world, *sounds_out.lived(world, sounds_out.FIXED[way], {**sounds_out.OURS, **ours}, seed)


class SoundsOutTest(unittest.TestCase):
    def test_if_he_knows_she_never_leaves(self):
        for seed in range(12):
            world, asked, left, stays = played(seed, "knowing", leaves=0.5)
            self.assertIsNone(left)
            self.assertEqual("marie" in world.knows, stays)
            self.assertEqual(asked, 0)

    def test_asking_once_with_answers_that_are_always_right_never_loses_her(self):
        for seed in range(12):
            world, asked, left, stays = played(seed, "asks_once", leaves=0.5, right=1.0)
            self.assertIsNone(left)
            self.assertEqual("marie" in world.knows, stays)
            self.assertEqual(asked, 1)

    def test_a_policy_does_not_see_what_she_would_do(self):
        way = sounds_out.chooses([0.1] * sounds_out.SIZE)
        sees = dict.fromkeys(sounds_out.SEES, 0.0)
        self.assertEqual(way(sees, True), way(sees, False))


if __name__ == "__main__":
    unittest.main()
