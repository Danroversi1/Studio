import unittest

import numpy as np

from sims import the_last_resort as m
from sims import who_paid_for_it


class TheLastResort(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.life = m.run({}, 110001)

    def test_he_remembers_the_harm_whoever_paid(self):
        rng = np.random.default_rng(0)
        n = {**m.OURS, "beyond": 0.1, "trusts": 1.0, "people": 400}
        meant, passed = who_paid_for_it.careers(rng, n)
        noise = rng.gumbel(size=meant.shape)
        (p1, c1), (p2, c2) = (m.recalls(meant, passed, past, True, noise, n) for past in m.PASTS)
        self.assertAlmostEqual(p1.mean(), p2.mean(), delta=0.01)
        self.assertGreater(c1.mean(), 2 * c2.mean())

    def test_a_question_that_he_does_not_trust_at_all_adds_no_harm_he_expects(self):
        rng = np.random.default_rng(0)
        n = {**m.OURS, "beyond": 0.1, "trusts": 0.0, "people": 400}
        meant, passed = who_paid_for_it.careers(rng, n)
        noise = rng.gumbel(size=meant.shape)
        asked, not_asked = (m.recalls(meant, passed, "he_paid", a, noise, n)[0].mean() for a in (True, False))
        self.assertLessEqual(asked, not_asked)

    def test_the_call_changes_nothing_if_ilya_speaks_anyway(self):
        life = m.run({"ours": {"name": 1.0}}, 110001)
        self.assertEqual(life["speaks_spared"], 100)
        self.assertEqual(life["call_alone"], 0)

    def test_seeing_armand_step_back_helps_unless_the_question_has_already_stopped_him(self):
        for past in m.PASTS:
            self.assertLess(self.life[f"waited_told_{past}_not"], self.life[f"raced_told_{past}_not"])
        # then it can only turn doing nothing into a small trial, which now and then misses a harm
        self.assertLess(abs(self.life["waited_told_he_paid_asked"] - self.life["raced_told_he_paid_asked"]), 1)

    def test_what_is_beyond_everybody_is_round_126s(self):
        self.assertEqual(m.OURS["beyond"], 0.3)
        self.assertNotEqual(self.life["both"], m.run({"dial": ["beyond", 0.6]}, 110001)["both"])

    def test_same_seed_same_life(self):
        self.assertEqual(self.life, m.run({}, 110001))


if __name__ == "__main__":
    unittest.main()
