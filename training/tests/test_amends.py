import unittest

from sims import amends

NEVER_COUNTS = {"plain": [0.0] * 5, "word": [0.0] * 5}


def play(plan, johnny, marie="ready", **numbers):
    """plan: whether he would come each time. She always accepts, and he always notices."""
    row = {"center": 0.0, "good": [0.1, 0.1], "test": True}
    rows = [(row, 0.0, 0.0, 0.5 if comes is None else 0.0 if comes else 0.99) for comes in plan]
    n = {**amends.NUMBERS, **numbers}
    return amends.play(rows, [0.0] * len(rows), 0.4, "hollow", n, johnny, marie, NEVER_COUNTS)


class AmendsTest(unittest.TestCase):
    def test_only_a_changed_johnny_comes_more_often(self):
        let_downs = {johnny: play([False, None, None], johnny)["let_downs"] for johnny in amends.JOHNNYS}
        self.assertEqual(let_downs["none"], let_downs["words"])
        self.assertEqual(let_downs["change"], let_downs["quiet"])
        self.assertLess(let_downs["change"], let_downs["none"])

    def test_words_bring_her_faith_back_and_proof_waits(self):
        plan = [False] * 3
        faith = {marie: play(plan, "words", marie)["words_in_faith"] for marie in ("ready", "proof")}
        self.assertGreater(faith["ready"], faith["proof"])
        self.assertEqual(faith["proof"], play(plan, "none")["words_in_faith"])

    def test_amends_cost_johnny_and_silence_does_not(self):
        quiet, change = (play([False], johnny)["johnny_value"] for johnny in ("quiet", "change"))
        self.assertAlmostEqual(quiet - change, 100 * amends.NUMBERS["effort"])


if __name__ == "__main__":
    unittest.main()
