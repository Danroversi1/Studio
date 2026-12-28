import unittest

import numpy

from sims import formative
from sims.formative import COUNT, LEAN, NUMBERS, Life, chances, leaning, live, run


class FormativeTest(unittest.TestCase):
    def test_a_past_that_adds_nothing_changes_nothing(self):
        life = Life(1, NUMBERS, 600)
        bare, _ = live(life, NUMBERS)
        self.assertTrue((live(life, {**NUMBERS, "cap": 0.0}, range(COUNT))[0] == bare).all())
        self.assertTrue((live(life, {**NUMBERS, "recall": 0.0, "stray": 0.0}, range(COUNT))[0] == bare).all())

    def test_memory_ten_has_no_lesson_yet(self):
        life = Life(2, NUMBERS, 600)
        self.assertTrue((live(life, NUMBERS, (9,))[0] == live(life, NUMBERS)[0]).all())
        self.assertEqual(leaning(9, LEAN, 1.0), [0.0, 0.0, 0.0])

    def test_no_memory_adds_more_than_the_cap(self):
        for memory in range(COUNT):
            self.assertLessEqual(sum(leaning(memory, LEAN, 0.15)), 0.15)

    def test_the_closed_form_matches_the_noise(self):
        worth, luck = numpy.array([0.2, 0.0, -0.1]), numpy.random.default_rng(3)
        picks = (worth + formative.NOISE * luck.gumbel(size=(200000, 3))).argmax(1)
        for act, share in enumerate(chances(worth)):
            self.assertAlmostEqual((picks == act).mean(), share, delta=0.01)

    def test_a_lesson_cannot_act_before_it_changes(self):
        life = Life(4, NUMBERS, 600)
        other = [formative.SAY] * COUNT
        kept, _ = live(life, NUMBERS, range(COUNT))
        turned, _ = live(life, NUMBERS, range(COUNT), lambda i: LEAN if i < 300 else other)
        self.assertTrue((kept[:300] == turned[:300]).all())
        self.assertFalse((kept[300:] == turned[300:]).all())

    def test_if_he_believes_they_know_the_memory_stays_away(self):
        told = {past: run({"study": "nobody_knows", "past": past}, 5)["told_if_known"] for past in ("none", "tells")}
        self.assertEqual(told["none"], told["tells"])

    def test_the_same_seed_gives_the_same_life(self):
        for study, extra in (("whole_man", {"childhoods": 3}), ("low_mood", {}), ("the_hunch", {"past": "both"})):
            self.assertEqual(run({"study": study, **extra}, 6), run({"study": study, **extra}, 6))
