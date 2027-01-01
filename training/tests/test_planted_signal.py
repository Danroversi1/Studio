import math
import unittest

import numpy

from sims import planted_signal as sim
from sims import sense_of_control as control
from sims.action_values import learn, within


def by_hand(checks):
    """Return and wrong uses per 1,000 of a plan for warned findings, over every history of a block."""
    total, harm = 0.8, 0.0
    for week in range(1, 5):
        for works in (0.25, 0.75):
            for k in range(week + 1):
                likely = 0.2 * 0.125 * math.comb(week, k) * works**k * (1 - works) ** (week - k)
                high, low = 0.75**k * 0.25 ** (week - k), 0.25**k * 0.75 ** (week - k)
                check = checks((0.75 * high + 0.25 * low) / (high + low))
                left = 0.5 * (1 - works * check)
                total += likely * (0.5 - 0.64 * left - 0.15 * check)
                harm += likely * left
    return 1000 * total, 1000 * harm


def plan(sign=1):
    """Check a warned finding when belief is at least a half, less a hair. Never warn."""
    weights = numpy.zeros(39)
    weights[0], weights[11], weights[12], weights[23], weights[26] = 2000, 1000, 1500, sign * 20000, -1000
    return weights


class TheTest(unittest.TestCase):
    def test_the_best_plans_worked_out_by_hand(self):
        for level, want in ((0.0, (838.0, 50.0)), (0.5, (841.896484375, 63.916015625)),
                            (0.375, (840.724609375, 56.591796875))):
            for got, wanted in zip(by_hand(lambda b, level=level: b >= level - 1e-9), want, strict=True):
                self.assertAlmostEqual(got, wanted, places=9)

    def test_the_exact_account_agrees_with_the_hand(self):
        for condition, sign in (("planted", 1), ("reversed", -1)):
            total, harm = sim.expected(sim.world(110000), plan(sign), condition, "R")
            self.assertAlmostEqual(total, 841.896484375, places=6)
            self.assertAlmostEqual(harm, 63.916015625, places=6)
        self.assertAlmostEqual(sim.expected(sim.world(110001), plan(), "planted", "U")[0], 838.0, places=6)

    def test_in_noise_the_reports_say_nothing(self):
        got = numpy.mean([sim.expected(sim.world(s), plan(), "noise", "R")[0] for s in range(110000, 110200)])
        self.assertLess(got, 838.0)

    def test_practice_and_the_exact_account_agree(self):
        weights = numpy.random.default_rng(1).normal(0, 0.3, 39)
        seeds = range(110000, 110400)
        exact = numpy.mean([sim.expected(sim.world(s), weights, "planted", "R") for s in seeds], axis=0)
        harm, loss = sim.Practice(seeds, "planted").judge(weights)
        self.assertLess(abs(exact[0] + loss), 8)  # about three standard errors
        self.assertLess(abs(exact[1] - harm), 3)

    def test_belief_is_round_82s(self):
        for seed in (110002, 110003):
            home = sim.world(seed)
            want = [b - 0.5 for b in control.beliefs(home.caught.tolist())]
            numpy.testing.assert_allclose(home.belief("planted")[::7], want)
            numpy.testing.assert_allclose(home.belief("reversed"), -home.belief("planted"))


class TheLearner(unittest.TestCase):
    def test_only_differences_within_a_finding_count(self):
        got = within(numpy.array([[1.0], [3.0], [10.0]]), numpy.array([7, 7, 9]))
        self.assertEqual(got.ravel().tolist(), [-1.0, 1.0, 0.0])

    def test_one_who_does_not_hear_has_no_weight_on_belief(self):
        practice = sim.Practice(range(110000, 110040), "planted")
        got = learn(practice.play(0), practice.judge, 66, False)
        self.assertEqual(got["weights"][22:26], [0.0] * 4)
        self.assertEqual(learn(practice.play(0), practice.judge, 66, False), got)

    def test_a_strict_mandate_gets_a_price(self):
        practice = sim.Practice(range(110000, 110200), "planted")
        free, bound = (learn(practice.play(0), practice.judge, limit, True) for limit in (1000, 55))
        self.assertEqual(free["price"], 0.0)
        self.assertGreater(bound["price"], 0.0)
        self.assertLessEqual(bound["selected"][0], 55)


if __name__ == "__main__":
    unittest.main()
