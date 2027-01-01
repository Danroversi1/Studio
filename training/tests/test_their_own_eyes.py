import unittest

from sims import their_own_eyes as eyes


def sign(own, theirs, seen, did=0.0):
    return {"own": own, "met": 100, "theirs": theirs, "seen": seen, "did": did, "acts": 0.0}


class TheirOwnEyesTest(unittest.TestCase):
    def test_by_hand(self):
        """It was right for him 90 of 100 times, and never in the 10 times that he saw them meet it."""
        s = sign(90, 0, 10)
        self.assertAlmostEqual(eyes.believed("projection", s), 91 / 102)
        self.assertAlmostEqual(eyes.believed("pooled", s), 91 / 112)
        self.assertAlmostEqual(eyes.believed(2, s), 2 * (91 / 102) / 12)

    def test_with_nothing_seen_he_falls_back_on_himself(self):
        s = sign(90, 0, 0)
        for lean in eyes.LEANS:
            self.assertAlmostEqual(eyes.believed(lean, s), eyes.believed("projection", s))

    def test_what_was_hidden_changes_nothing(self):
        """Whatever a sign told them behind his back, he expects the same."""
        others = [sign(90, 0, 10, 0.6), sign(10, 9, 10, 0.2), sign(90, 9, 10, 0.2), sign(10, 1, 10, 0.6)]
        there, elsewhere = sign(10, 0, 0) | {"acts": 0.1}, sign(10, 0, 0) | {"acts": 0.9}
        for way in ("counts", "pooled", "projection", 2):
            self.assertEqual(eyes.foretells(way, others, there), eyes.foretells(way, others, elsewhere))

    def test_he_finds_out_whose_past_counts(self):
        """They do 0.6 where the sign told them no, and 0.2 where it told them yes, whatever it told him."""
        told = [(90, 0), (10, 10), (90, 10), (10, 0), (90, 0), (10, 10)]
        self.assertIn(eyes.best([sign(own, theirs, 10, 0.2 if theirs else 0.6) for own, theirs in told]), eyes.LEANS)

    def test_or_that_they_are_like_him(self):
        """Here they follow his meaning, and what he saw of them is noise."""
        told = [(90, 5), (10, 5), (70, 4), (30, 6), (50, 7), (20, 3)]
        self.assertEqual(eyes.best([sign(own, theirs, 10, 0.7 - own / 200) for own, theirs in told]), "projection")

    def test_same_seed_same_result(self):
        self.assertEqual(eyes.run({}, 5), eyes.run({}, 5))


if __name__ == "__main__":
    unittest.main()
