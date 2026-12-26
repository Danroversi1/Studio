import unittest

from sims import she_asks, world_env
from tests.test_world_env import start


def played(seed, arm, evades=0.25):
    world = world_env.World(start(seed))
    marie = she_asks.Marie(world, she_asks.FIXED[arm], evades, seed)
    she_asks.lived(world, marie.answers)
    return world, marie


class SheAsksTest(unittest.TestCase):
    def test_a_marie_who_never_asks_is_never_told(self):
        for seed in range(6):
            world, marie = played(seed, "never")
            self.assertEqual(marie.asked, 0)
            self.assertNotEqual(world.knows.get("marie", (0, None))[1], "johnny")

    def test_one_who_always_asks_starts_on_the_first_evening(self):
        for seed in range(6):
            self.assertEqual(played(seed, "always")[1].first, 3)

    def test_an_evasive_answer_hurts_her(self):
        for seed in range(12):
            plain, marie = played(seed, "always", 0.0)
            if marie.asked > 1 or "marie" not in plain.knows:
                hurt, _ = played(seed, "always", 1.0)
                nights = [[day["evening"]["faith"] for day in w.record if day["evening"]] for w in (plain, hurt)]
                self.assertGreaterEqual(sum(nights[0]), sum(nights[1]))

    def test_he_tells_her_on_day_1(self):
        self.assertEqual(played(1, "he_tells")[0].knows["marie"][:2], (1, "johnny"))


if __name__ == "__main__":
    unittest.main()
