import unittest

from sims import the_friend, world_env
from tests.test_world_env import start


def played(seed, airs):
    return the_friend.lived(world_env.World(start(seed)), airs)


class TheFriendTest(unittest.TestCase):
    def test_nobody_choosing_is_round_52(self):
        world = world_env.World(start(3))
        while not world.over:
            world.step()
        self.assertEqual(world.record, played(3, None).record)

    def test_they_see_whether_johnny_told_marie(self):
        seen = []
        for seed in range(8):
            world = played(seed, lambda sees: seen.append(sees["marie_told"]) or False)
            told = world.knows.get("marie")
            if told and "newscaster" in world.knows:
                self.assertEqual(seen[-1], 1.0)
        self.assertIn(0.0, seen)

    def test_a_story_that_is_out_at_once_is_out_all_the_time(self):
        for seed in range(8):
            world = played(seed, the_friend.FIXED["at_once"])
            if world.aired:
                share_out, aired, _ = the_friend.wants(world)
                self.assertEqual(aired, 100.0)
                self.assertAlmostEqual(share_out, 100 * (61 - world.aired[0]) / 60)
                self.assertEqual(world.aired[0], max(1, world.knows["newscaster"][0]))


if __name__ == "__main__":
    unittest.main()
