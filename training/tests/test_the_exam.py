import json
import unittest
from unittest import mock

from sims import the_exam
from sims.one_world import NUMBERS
from tests.test_all_at_once import STATE, story


class TheExamTest(unittest.TestCase):
    def test_the_same_couple_meets_the_same_world(self):
        couple = story(1)
        self.assertEqual(the_exam.begin(couple, NUMBERS, 1), the_exam.begin(couple, NUMBERS, 1))

    def test_every_arm_is_measured_against_the_same_two(self):
        with mock.patch.object(the_exam, "Couple", lambda seed, state: story(seed)):
            the_exam._last.clear()
            got = {arm: the_exam.run({"arm": arm, "state": STATE}, 2) for arm in the_exam.MOVERS}
        the_exam._last.clear()
        self.assertEqual(len({json.dumps(row["gap"]) for row in got.values()}), 1)
        self.assertEqual(got["nobody"]["closed"], 0.0)
        self.assertEqual(got["himself"]["short"], 0.0)
        for row in got.values():
            self.assertAlmostEqual(row["closed"] + row["short"], row["gap"])


if __name__ == "__main__":
    unittest.main()
