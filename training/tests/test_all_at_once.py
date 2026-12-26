import json
import random
import unittest
from unittest import mock

from sims import all_at_once
from sims.good_word import key
from sims.one_world import NUMBERS
from tests.test_one_johnny import LEARNED, evenings

STATE = {**dict.fromkeys(all_at_once.round24.MODES, ()), "order": list(all_at_once.MOVED),
         "lessons": {"null": LEARNED, key(["eases", 0.3]): LEARNED,
                     **{key(["sensitivity", value]): LEARNED for value in (0.1, 0.2, 0.3, 0.6)}}}


def story(seed):
    with mock.patch.object(all_at_once.good_word, "invitations", lambda *_, **__: (None, None, evenings(seed))):
        return all_at_once.Story(seed, STATE)


class AllAtOnceTest(unittest.TestCase):
    def test_numbers_move_within_their_width_and_chances_stay_chances(self):
        for name in all_at_once.MOVED:
            for u in (0.0, 0.5, 0.999):
                value = all_at_once.moved(name, u, 2.0, [0.2, 0.3, 0.6])
                self.assertGreater(value, 0)
                self.assertLessEqual(value, 2 * NUMBERS[name])
                if NUMBERS[name] < 1:
                    self.assertLess(value, 1)
        self.assertAlmostEqual(all_at_once.moved("stakes", 0.5, 2.0, []), NUMBERS["stakes"])
        self.assertAlmostEqual(all_at_once.moved("opens", 0.5, 2.0, []), NUMBERS["opens"])

    def test_only_sensitivities_with_lessons_are_used(self):
        self.assertEqual(all_at_once.lessons(STATE, 2.0), [0.2, 0.3, 0.6])

    def test_the_same_world_pays_the_same(self):
        self.assertEqual(json.dumps(story(1).pays(NUMBERS)), json.dumps(story(1).pays(dict(NUMBERS))))

    def test_fixed_numbers_are_ours(self):
        place = all_at_once.places(random.Random(1))
        self.assertEqual(all_at_once.world(place, 2.0, [0.3], all_at_once.MOVED), NUMBERS)
        self.assertNotEqual(all_at_once.world(place, 2.0, [0.3], ("push",)), NUMBERS)

    def test_a_number_this_world_does_not_read_changes_nothing(self):
        same = story(2)
        self.assertEqual(same.pays(NUMBERS), same.pays({**NUMBERS, "looks": 0.3}))


if __name__ == "__main__":
    unittest.main()
