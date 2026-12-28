import math
import random
import unittest

import numpy as np

from sims import what_he_signed as him
from sims.what_he_signed import FRESH, GRID, OURS


def belief_in(*columns):
    """Certain that exactly these causes are at work, each losing 12%."""
    row = [0.12 if i in columns else 0.0 for i in range(4)]
    return (GRID == row).all(axis=1).astype(float)


class WhatHeSignedTest(unittest.TestCase):
    def test_without_evidence_he_thinks_what_he_thought(self):
        belief = him.leaning(random.Random(1))
        self.assertLess(np.abs(him.learns(belief, 0, 1, 0, 0) - belief).max(), 1e-10)

    def test_summaries_alone_cannot_tell_summary_from_everywhere(self):
        summary, everywhere = belief_in(2).argmax(), belief_in(3).argmax()
        belief = him.leaning(random.Random(2))
        before = math.log(belief[summary] / belief[everywhere])
        for agent, traced, lost in ((0, 40, 6), (1, 90, 8), (0, 300, 41)):
            belief = him.learns(belief, agent, 1, traced, lost)
        self.assertAlmostEqual(math.log(belief[summary] / belief[everywhere]), before, places=8)

    def test_eighteen_warnings_that_the_full_record_kept(self):
        belief = 0.5 * belief_in(2) + 0.5 * belief_in(3)
        belief = him.learns(belief, 0, 0, 18, 0)
        self.assertAlmostEqual(float(belief @ belief_in(2)), 0.909, places=3)

    def test_who_knows_the_truth_answers_right_and_regrets_nothing(self):
        for cause, columns, answers in (("summary", (2,), [True, True, False, False]),
                                        ("agent", (0,), [True, False, True, False]),
                                        ("everywhere", (3,), [True] * 4)):
            his, best, regret = him.fresh(belief_in(*columns), 1.0, {**OURS, "cause": cause})
            self.assertEqual((his, best, regret), (answers, answers, 0.0))

    def test_what_he_must_care_before_it_pays(self):
        """20 x .30 x .50 x .719 x .12 x .90 = 0.232956 prevented, at 10 each, against a price of 1."""
        for counts, pays in ((0.429, False), (0.430, True)):
            self.assertEqual(him.worth(0.12, counts, OURS) > 0, pays)

    def test_caring_changes_no_belief_when_he_sees_the_same(self):
        runs = [him.run({"history": "unnoticed", "lab": "mixed", "ours": {"even": True, "duty": duty}}, 3)
                for duty in (0.1, 0.75)]
        for name in FRESH:
            self.assertEqual(runs[0][f"thinks_{name}"], runs[1][f"thinks_{name}"])

    def test_every_lab_has_the_same_lines(self):
        weeks = [him.week_of(7, 3, lab, OURS) for lab in ("one", "two", "mixed")]
        for lines in zip(*weeks, strict=True):
            self.assertEqual(len({recorded for _, recorded, _ in lines}), 1)
            self.assertEqual(lines[0][2], lines[1][2])

    def test_the_past_weighs_what_the_history_says(self):
        self.assertEqual(him.weight("removed", 0.3, OURS), (1.0, 1.0))
        self.assertEqual(him.weight("another", 0.9, OURS), (0.0, OURS["duty"]))
        self.assertAlmostEqual(him.weight("unnoticed", 0.0, OURS)[0], 0.045)


if __name__ == "__main__":
    unittest.main()
