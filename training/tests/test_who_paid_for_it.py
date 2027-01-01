import unittest

import numpy as np

from sims import who_paid_for_it as m


class WhoPaidForIt(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.life = m.run({}, 110001)

    def test_he_is_mostly_right(self):
        self.assertLess(self.life["failed"], 25)

    def test_without_a_disaster_asking_changes_nothing(self):
        for name in m.RIVAL:
            self.assertEqual(self.life[f"harm_none_wrong_{name}"], self.life[f"harm_none_nothing_{name}"])

    def test_if_speaking_does_nothing_no_sentence_matters(self):
        r = m.run({"ours": {"speaks": 0.0}}, 110001)
        for key in ("asking_helps_race", "asking_hurts_race", "flattery_race"):
            self.assertEqual(r[key], 0)

    def test_the_disaster_costs_him_only_if_he_paid(self):
        rng = np.random.default_rng(0)
        meant, passed = m.careers(rng, m.OURS)
        self.assertTrue((m.with_past(meant, passed, "he_paid", m.OURS)[0][:, 0] == -50).all())
        self.assertTrue((m.with_past(meant, passed, "others_paid", m.OURS)[0][:, 0] > 0).all())

    def test_judging_by_failures_alone_expects_more_harm(self):
        meant = np.array([[3.0, 3.0, -5.0, -5.0]])
        good, bad = (m.judges(meant, np.array([idx])) for idx in ([0, 1], [2, 3]))
        self.assertLess(good[0][0], bad[0][0])

    def test_the_sentences_are_compared_on_the_same_lives(self):
        self.assertEqual(self.life, m.run({}, 110001))


if __name__ == "__main__":
    unittest.main()
