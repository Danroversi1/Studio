import random
import unittest

from sims import not_knowing as blank


def sign(own, theirs, seen):
    return {"own": own, "met": 100, "theirs": theirs, "seen": seen, "acts": 0.5, "same": True}


class NotKnowingTest(unittest.TestCase):
    def test_with_nothing_seen_he_is_as_sure_as_people_are_alike(self):
        self.assertAlmostEqual(blank.reads_alike(sign(90, 0, 0), 0.8), 0.8)

    def test_by_hand_one_look(self):
        """Mine is 91/102. He saw it tell them no, once: 0.8 x 11/102 against 0.2 x 91/102."""
        self.assertAlmostEqual(blank.reads_alike(sign(90, 0, 1), 0.8), 0.8 * 11 / (0.8 * 11 + 0.2 * 91))

    def test_nothing_to_find_out_if_both_readings_say_the_same(self):
        found = blank.finds_out(0.7, {"worth": 0.6, "heeds": 0.8}, sign(90, 0, 0), (0.4, 0.4, 0.5, 0.4), 0.01)
        self.assertEqual(found["quietly", "picks"]["asks"], 0)

    def test_finding_out_quietly_by_hand(self):
        """Worth 1. They step in for sure, or never, and he can't tell. Knowing saves him the effort half the time."""
        at = sign(90, 0, 0) | {"acts": 1.0}
        found = blank.finds_out(1.0, {"worth": 1.0, "heeds": 0.0}, at, (1.0, 0.0, 0.5, 1.0), 0.0)
        never, always = found["never", "always"], found["quietly", "always"]
        self.assertAlmostEqual(always["value"], 100.0)
        # Without it he steps in if the effort is below 0.5: 20 of 40 efforts, 0.25 each on average.
        self.assertAlmostEqual(never["value"], 100.0 - 12.5)

    def test_a_question_changes_what_they_do(self):
        """They would have come for sure. Once they know that he knows, they never do, and he had counted on it."""
        them, at = {"worth": 1.0, "heeds": 1.0}, sign(90, 0, 0) | {"acts": 1.0}
        found = blank.finds_out(0.5, them, at, (1.0, 1.0, 0.5, 1.0), 0.0)
        self.assertEqual(found["never", "always"]["open"], 0.0)
        self.assertEqual(found["ignored", "always"]["open"], 100.0)

    def test_what_changed_does_not_reach_him(self):
        """What he saw comes from the old meaning, what they do from the new one."""
        n = {**blank.OURS, "right": 1.0}
        old = blank.one_sign(random.Random(1), n, {"worth": 1.0, "heeds": 1.0}, True, 30, now=False)
        self.assertEqual(old["theirs"] > 15, old["own"] > 50)
        self.assertEqual(old["acts"] > 0.5, old["own"] > 50)

    def test_same_seed_same_result(self):
        self.assertEqual(blank.run({"ours": {"people": 3}}, 5), blank.run({"ours": {"people": 3}}, 5))


if __name__ == "__main__":
    unittest.main()
