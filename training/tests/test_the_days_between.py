import unittest

import numpy as np

from sims import the_days_between as days
from sims.the_days_between import (
    ACTS,
    HARM_GOES_ON,
    LINKS,
    OURS,
    OVER,
    SECRET,
    START,
    STATES,
    TOLD,
    UNAWARE,
    WARNED,
    WAYS,
    index,
)


class DaysBetweenTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.he, cls.truth, cls.belief = days.everybody(1, OURS, 0)
        cls.move, cls.worth, cls.facts = days.week(cls.he, cls.truth, OURS)

    def test_every_road_leads_somewhere(self):
        np.testing.assert_allclose(self.move.sum(axis=2), 1.0)

    def test_harm_that_has_ended_stays_ended(self):
        self.assertEqual(self.move[:, HARM_GOES_ON:, :HARM_GOES_ON].sum(), 0.0)
        self.assertEqual(self.facts["harm"][:, HARM_GOES_ON:].sum(), 0.0)

    def test_a_repair_works_as_often_as_said(self):
        """By hand: 0.2 without knowing why, 0.5 with it, and what the review does to the rest."""
        a, review = ACTS.index(("repair", "nothing")), self.truth["review"]
        for why, works in ((0, 0.2), (1, 0.5)):
            ends = self.move[a, index(0, why, OVER, START), HARM_GOES_ON:].sum()
            self.assertAlmostEqual(ends, works + (1 - works) * review)

    def test_marie_decides_once(self):
        for a in range(len(ACTS)):
            for marie in (TOLD, SECRET, OVER):
                to = self.move[a, index(0, 0, marie, START)].reshape(days.SHAPE).sum(axis=(0, 1, 3))
                self.assertEqual(to[UNAWARE] + to[WARNED], 0.0)
                self.assertEqual(self.facts["misled"][a, index(0, 0, marie, START)], 0.0)

    def test_the_question_keeps_every_road(self):
        gives = np.random.default_rng(1).random((len(days.ASKED), STATES)) < 0.5
        kept, named, _, _ = days.question(self.he, self.truth["asked"], 0.25, gives)
        np.testing.assert_allclose(kept.sum(axis=1) + named.sum(axis=1), 1.0)
        self.assertEqual((kept + named)[HARM_GOES_ON:, :HARM_GOES_ON].sum(), 0.0)

    def test_the_plan_is_the_best_there_is(self):
        """No single change of a week's choice does better, by what he expects himself."""
        ahead, _ = days.best(self.move, self.worth, 0.97, lambda _: (np.eye(STATES), np.zeros(STATES)))
        np.testing.assert_allclose((self.worth + 0.97 * self.move @ ahead).max(axis=0), ahead, atol=1e-7)

    def test_expecting_the_truth_is_never_worse(self):
        sure = days.decides(self.he, self.truth, OURS, LINKS)
        best = days.lives(self.he, self.truth, OURS, *sure)["his"]
        for links in WAYS.values():
            choice = days.decides(self.he, self.belief, OURS, links)
            self.assertLessEqual(days.lives(self.he, self.truth, OURS, *choice)["his"], best + 1e-3)

    def test_without_the_links_the_review_cannot_matter(self):
        for seed in (1, 2, 3):
            out = days.run({}, seed)
            self.assertEqual(out["tomorrow_continuing"], 0.0)

    def test_a_name_is_given_once(self):
        out = days.run({}, 4)
        self.assertLessEqual(max(v for k, v in out.items() if k.startswith("named_")), 100.0 + 1e-6)


if __name__ == "__main__":
    unittest.main()
