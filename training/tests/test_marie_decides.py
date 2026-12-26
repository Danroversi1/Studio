import json
import unittest
from pathlib import Path

from sims import marie_decides
from sims.he_chooses import starts
from sims.marie_decides import ALWAYS, GRACE, OURS, PLANS, PRESS, best, decides, lived
from sims.world_env import World

LESSONS = json.loads((Path(__file__).parent.parent / "checkpoints/r42-bad-spell.json").read_text())
LESSONS = LESSONS.get("state", LESSONS)


class MarieDecidesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.stories = starts(range(90000, 90012), LESSONS)

    def life(self, start, when, how="whole", deed="holds"):
        world = World(start)
        return world, *lived(world, when, how, ALWAYS[deed], OURS)

    def test_she_knows_on_the_day_he_tells_her_and_else_from_the_show(self):
        for start in self.stories:
            for when, day in (("before", 1), ("that_night", PRESS), ("eve", PRESS + GRACE - 1), ("show", PRESS + GRACE)):
                world, knew, days = self.life(start, when)
                self.assertEqual(knew, day)
                self.assertEqual(world.knows["marie"][1], "air" if when == "show" else "johnny")
                self.assertEqual(world.aired[0], PRESS + GRACE)
                self.assertEqual(len(days), 61 - day)

    def test_half_the_truth_hurts_less_at_first_and_more_when_the_show_brings_the_rest(self):
        for start in self.stories:
            whole, half = (self.life(start, "that_night", how, "space")[2] for how in ("whole", "halves"))
            self.assertLess(half[0]["hurt"], whole[0]["hurt"])
            self.assertGreater(half[GRACE]["hurt"], whole[GRACE]["hurt"])

    def test_if_she_asks_she_has_the_rest_the_same_day(self):
        for start in self.stories:
            whole, half = (self.life(start, "that_night", how, "asks")[2] for how in ("whole", "halves"))
            self.assertAlmostEqual(half[0]["hurt"], whole[0]["hurt"])

    def test_space_takes_the_evening_and_only_that_day(self):
        world, _, days = self.life(self.stories[0], "that_night", deed="space")
        self.assertFalse(any(day["evening"]["shared"] for day in days[1:] if day["evening"]))
        self.assertGreater(world.day, 59)

    def test_a_plan(self):
        plan = decides((1, 0.2, 0.5))
        self.assertEqual(plan({"asked": 0, "hurt": 9.0, "his": 0.0}), "asks")
        self.assertEqual(plan({"asked": 1, "hurt": 0.3, "his": 0.1}), "space")
        self.assertEqual(plan({"asked": 1, "hurt": 0.3, "his": 0.5}), "holds")

    def test_the_best_plan_is_the_best(self):
        rows = [[0.0] * len(PLANS), [0.0] * len(PLANS)]
        rows[1][7] = 1.0
        self.assertEqual(best(rows), PLANS[7])

    def test_how_she_hears_it_on_the_show_is_one_way(self):
        self.assertEqual(len(marie_decides.WAYS), 10)


if __name__ == "__main__":
    unittest.main()
