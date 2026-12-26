import unittest

from sims import who_saves, world_env
from tests.test_world_env import start


def played(seed, *movers, **ours):
    return who_saves.lived(world_env.World(start(seed)), movers, {**who_saves.OURS, **ours}, seed)


class WhoSavesTest(unittest.TestCase):
    def test_moved_by_nobody_he_tells_her_only_if_she_asks(self):
        for seed in range(8):
            world = played(seed)
            knows = world.knows.get("marie")
            if knows and knows[1] == "johnny":
                self.assertEqual(knows[0] % 3, 0)

    def test_urged_by_ilya_he_tells_her_days_later(self):
        for seed in range(12):
            world = played(seed, "ilya", heeds=1.0)
            if "ilya" in world.knows and world.knows["ilya"][1] == "johnny" and world.knows["ilya"][0] <= 57:
                self.assertLessEqual(world.knows["marie"][0], world.knows["ilya"][0] + who_saves.OURS["puts_off"])

    def test_by_himself_he_tells_her_on_day_1(self):
        self.assertEqual(played(1, "himself").knows["marie"][:2], (1, "johnny"))


if __name__ == "__main__":
    unittest.main()
