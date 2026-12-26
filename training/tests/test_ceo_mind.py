import unittest

from sims import ceo_mind
from sims.ceo_mind import CRASH, PROMISE, RIVAL, Story, value


def day(busy, used, checked=False, told=False, harm=False):
    return busy, 1.0, {"used": used, "checked": checked, "told": told, "harm": harm}


class CeoMindTest(unittest.TestCase):
    def test_a_rivals_launch_and_a_promise_are_the_same_on_an_ordinary_day(self):
        days = [day(False, True), day(False, False, checked=True), day(False, True, harm=True)]
        self.assertEqual(value(days, RIVAL, CRASH), value(days, PROMISE, CRASH))

    def test_what_a_missed_launch_week_takes(self):
        gap = value([day(True, True)], PROMISE, CRASH) - value([day(True, False)], PROMISE, CRASH)
        self.assertAlmostEqual(gap, ceo_mind.WORTH + PROMISE)

    def test_a_check_brings_half_of_it(self):
        late = value([day(True, True)], PROMISE, CRASH) - value([day(True, True, checked=True)], PROMISE, CRASH)
        self.assertAlmostEqual(late, PROMISE / 2 + ceo_mind.CHECK)

    def test_every_mind_lives_the_same_story(self):
        one, two = Story(90000), Story(90000)
        self.assertEqual(one.rows, two.rows)
        self.assertEqual({push for _, push, _ in one.lived(None)}, {1.0, ceo_mind.PUSH})


if __name__ == "__main__":
    unittest.main()
