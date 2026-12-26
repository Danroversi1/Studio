import unittest

from sims import bad_spell

LEARNED = {"plain": [0.0] * 5, "word": [0.0] * 5}
ROW = {"center": 0.0, "good": [0.1, 0.1], "test": True}


class BadSpellTest(unittest.TestCase):
    def play(self, johnny, gives=0.0, came=0.5, count=60):
        # A draw of 0.5 means he comes when he is himself and not during the spell.
        return bad_spell.play([(ROW, gives, 0.0, came)] * count, bad_spell.NUMBERS, johnny, False, LEARNED)

    def test_only_the_spell_hurts(self):
        self.assertEqual(self.play("none")["hurt"], 0)
        self.assertEqual(self.play("none")["faith_during"], 100)
        self.assertGreater(self.play("pretends")["hurt"], 0)
        self.assertLess(self.play("pretends")["faith_during"], 100)

    def test_telling_hurts_less_than_a_word_he_cannot_keep(self):
        self.assertLess(self.play("tells")["hurt"], self.play("pretends")["hurt"])

    def test_faith_comes_back_when_he_does(self):
        got = self.play("pretends")
        self.assertGreater(got["faith_after"], 0)
        self.assertLess(got["faith_back_after"], bad_spell.AFTER)

    def test_no_invitations_scores_zero(self):
        self.assertEqual(self.play("pretends", count=0)["marie_value"], 0)


if __name__ == "__main__":
    unittest.main()
