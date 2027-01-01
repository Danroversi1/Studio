import unittest

from sims import he_chooses, one_world, world_env
from tests.test_world_env import start, state_for


class HeChoosesTest(unittest.TestCase):
    def test_a_policy_sees_who_asks_and_what_he_knows(self):
        weights = [-1.0] * 2 * len(world_env.ASKERS) + [0.0] * len(he_chooses.SEES)
        weights[0], weights[1] = -1.0, 2.0
        tells = he_chooses.chooses(weights)
        sees = dict.fromkeys(he_chooses.SEES, 0.0)
        self.assertFalse(tells({**sees, "who": "marie", "asks": 0.0}))
        self.assertTrue(tells({**sees, "who": "marie", "asks": 1.0}))
        self.assertFalse(tells({**sees, "who": "ilya", "asks": 1.0}))

    def test_telling_nobody_and_telling_the_close_ones(self):
        nobody = he_chooses.lived(world_env.World(start(2)), he_chooses.FIXED["nobody"])
        self.assertFalse(any(day["told"] for day in nobody.record))
        close = he_chooses.lived(world_env.World(start(2)), he_chooses.FIXED["close"])
        self.assertEqual({who for day in close.record for who in day["told"]}, {"marie", "ilya"})

    def test_these_numbers_do_not_touch_what_comes_before_the_crash(self):
        for name in he_chooses.AFTER:
            n = {**one_world.NUMBERS, name: one_world.NUMBERS[name] * 0.4}
            for seed in range(3):
                ours = he_chooses.lived(world_env.World(start(seed), n), None)
                theirs = he_chooses.lived(world_env.World(state_for(seed, n), n), None)
                self.assertEqual(ours.record, theirs.record, name)


if __name__ == "__main__":
    unittest.main()
