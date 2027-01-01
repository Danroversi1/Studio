import unittest

from sims import hurt

N = hurt.NUMBERS


def rows(*plan):
    """(he gives his word, he comes) for invitations she always accepts."""
    row = {"center": 0.0, "good": [0.1, 0.1], "test": True}
    return [(row, 0.0 if word else 0.99, 0.0, 0.0 if came else 0.99) for word, came in plan]


class HurtTest(unittest.TestCase):
    def live(self, plan, hope):
        return list(hurt.live(rows(*plan), 0.5, "hollow", N, lambda kind, record, carried: hope))

    def test_the_more_she_trusted_the_more_it_hurts(self):
        sure, unsure = (self.live([(True, False)], hope)[0][6] for hope in (0.9, 0.3))
        self.assertAlmostEqual(sure, 3 * unsure)

    def test_an_evening_he_keeps_does_not_hurt_and_eases_what_she_carries(self):
        steps = self.live([(True, False), (True, True), (True, True)], 0.9)
        self.assertEqual(steps[1][6], 0)
        self.assertAlmostEqual(steps[2][7], steps[1][7] * N["eases"])

    def test_faith_ends_at_her_limit(self):
        learned = {"plain": [-5.0, 0, 0, 0, 0], "word": [-5.0, 0, 0, 0, 0]}
        plan = rows(*[(True, False)] * 4)
        faith = {limit: hurt.play(plan, 0.5, "hollow", N, limit, learned)["words_in_faith"] for limit in (0, 0.5, None)}
        self.assertEqual(faith, {0: 0, 0.5: 50, None: 100})

    def test_fear_of_hurt_makes_her_say_no_more_often(self):
        self.assertLess(hurt.says_yes(0.2, 0.5, {"sensitivity": 0.6}), hurt.says_yes(0.2, 0.5, {"sensitivity": 0.0}))


if __name__ == "__main__":
    unittest.main()
