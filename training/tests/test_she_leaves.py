import random
import unittest

from sims import she_leaves, world_env
from tests.test_world_env import start


def played(seed, way, **ours):
    world = world_env.World(start(seed))
    left = she_leaves.lived(world, she_leaves.WAYS[way], {**she_leaves.OURS, **ours}, random.Random(seed))
    return world, left


class SheLeavesTest(unittest.TestCase):
    def test_if_she_always_leaves_there_are_no_evenings_after(self):
        world, left = played(1, "tells", leaves=1.0)
        self.assertEqual(left, 1)
        self.assertFalse(any(day["evening"]["yes"] for day in world.record if day["evening"]))
        self.assertTrue(all(day["hurt"] >= world.blow for day in world.record))

    def test_if_she_never_leaves_it_is_round_53(self):
        world, left = played(1, "tells", leaves=0.0)
        self.assertIsNone(left)
        same = world_env.World(start(1))
        while not same.over:
            same.step({"johnny": she_leaves.WAYS["tells"]})
        self.assertEqual(world.record, same.record)

    def test_ilya_alone_keeps_it_from_her(self):
        for seed in range(8):
            world, left = played(seed, "all_but_her", leaves=1.0)
            self.assertNotIn("marie", world.knows)
            self.assertIsNone(left)

    def test_he_never_tells_her_himself_when_it_slips(self):
        for seed in range(8):
            world, _ = played(seed, "slips", leaves=0.5)
            self.assertNotEqual(world.knows.get("marie", (0, None))[1], "johnny")


if __name__ == "__main__":
    unittest.main()
