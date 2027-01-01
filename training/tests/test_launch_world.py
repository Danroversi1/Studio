import random
import unittest
from unittest import mock

from sims import launch_world, one_world, world_env
from tests.test_all_at_once import STATE
from tests.test_one_johnny import evenings


def run(seed=1, **params):
    with mock.patch.object(launch_world.good_word, "invitations", lambda *_, **__: (None, None, evenings(seed))):
        launch_world._last.clear()
        return launch_world.run({"scale": "severe", "state": STATE, **params}, seed)


class LaunchWorldTest(unittest.TestCase):
    def test_an_even_push_is_round_52_up_to_the_crash(self):
        n = {**one_world.NUMBERS, "push": 1.0}
        for seed in range(1, 8):
            old = world_env.before(random.Random(seed), evenings(seed), dict(n), STATE["lessons"]["null"])
            new = launch_world.before(random.Random(seed), evenings(seed), dict(n), STATE["lessons"]["null"], [1.0] * 400)
            self.assertEqual(old is None, new is None)
            if old:
                self.assertEqual((old[2], old[0].johnny.hurt, old[0].learned), (new[2], new[0].johnny.hurt, new[0].learned))

    def test_the_crash_is_the_same_whatever_comes_after_it(self):
        for seed in (1, 2, 3):
            self.assertEqual(run(seed, arm="weeks")["crash_in_launch"], run(seed, arm="calm")["crash_in_launch"])

    def test_another_calendar_changes_only_the_counting(self):
        one, two = run(arm="weeks"), run(arm="another")
        for name in ("harm", "used", "peace", "marie_value"):
            self.assertEqual(one[name], two[name])

    def test_with_no_launches_the_weeks_after_are_calm(self):
        self.assertEqual(run(arm="weeks", push=1.0), run(arm="calm", push=1.0))


if __name__ == "__main__":
    unittest.main()
