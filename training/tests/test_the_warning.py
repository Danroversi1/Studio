import random
import unittest

from sims import the_warning, world_env
from tests.test_world_env import start


def played(seed, grace, warns, **ours):
    return the_warning.lived(world_env.World(start(seed)), grace, warns, {**the_warning.OURS, **ours}, random.Random(seed))


class TheWarningTest(unittest.TestCase):
    def test_it_goes_on_air_after_the_days_of_grace(self):
        for seed in range(8):
            world = played(seed, 7, True)
            if world.aired:
                self.assertEqual(world.aired[0], world.knows["newscaster"][0] + 7)

    def test_a_johnny_who_heeds_it_is_always_first(self):
        for seed in range(12):
            world = played(seed, 7, True, heeds=1.0, puts_off=0.5)
            if world.aired:
                self.assertEqual(world.knows["marie"][1], "johnny")

    def test_a_warning_he_never_heeds_is_silence(self):
        for seed in range(6):
            self.assertEqual(played(seed, 7, True, heeds=0.0).record, played(seed, 7, False).record)


if __name__ == "__main__":
    unittest.main()
