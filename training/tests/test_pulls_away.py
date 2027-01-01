import unittest

from sims import pulls_away, world_env
from tests.test_world_env import start


def played(seed, way, stays, **ours):
    world = world_env.World(start(seed))
    return world, *pulls_away.lived(world, pulls_away.FIXED[way], {**pulls_away.OURS, **ours}, seed, stays)


class PullsAwayTest(unittest.TestCase):
    def test_she_is_away_for_that_long_and_comes_back(self):
        world, _, away = played(1, "at_once", False, away=21)
        self.assertEqual(away, 21)
        self.assertFalse(any(day["evening"]["yes"] for day in world.record[:21] if day["evening"]))
        self.assertNotIsInstance(world.home, pulls_away.Gone)

    def test_one_who_stays_close_is_never_away(self):
        for seed in range(6):
            self.assertEqual(played(seed, "at_once", True)[2], 0)

    def test_the_two_maries_are_weighed(self):
        ours = {**pulls_away.OURS, "hurts": 0.25, "away": 20}
        got = pulls_away.both(lambda: world_env.World(start(2)), pulls_away.FIXED["at_once"], ours, 2)
        self.assertAlmostEqual(got["away"], 5.0)


if __name__ == "__main__":
    unittest.main()
