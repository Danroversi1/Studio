import unittest

from sims import both_maries, sounds_out, world_env
from tests.test_learn import near
from tests.test_world_env import start
from trainloop.restarts import search


class BothMariesTest(unittest.TestCase):
    def test_the_two_maries_are_weighed_by_how_many_there_are(self):
        ours = {**sounds_out.OURS, "leaves": 0.25}
        got = both_maries.both(lambda: world_env.World(start(1)), sounds_out.FIXED["at_once"], ours, 1,
                               both_maries.measure)
        self.assertEqual(got["left"], 25.0)
        self.assertEqual(got["told_who_stays"], 75.0)
        self.assertEqual(got["told"], 100.0)

    def test_restarts_keep_the_best_run(self):
        weights, runs = search(near, 3, [0.0], [0.0], starts=3, generations=4)
        self.assertEqual(len(runs), 3)
        self.assertAlmostEqual(max(run["best"] for run in runs), near(weights, 0.0), places=4)


if __name__ == "__main__":
    unittest.main()
