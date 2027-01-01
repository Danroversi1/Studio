import unittest

import numpy as np

from sims import what_he_does as him
from sims.what_he_does import ACTS, DONE, KNOWN, OPEN, OURS, SECRET, at


class WhatHeDoesTest(unittest.TestCase):
    def setUp(self):
        self.he, self.believes = him.johnny(1, OURS)

    def test_every_choice_leads_somewhere_with_certainty(self):
        for repairable in (True, False):
            for eased in (True, False):
                move = him.world(self.he, repairable, eased, OURS)[0]
                self.assertLess(np.abs(move.sum(axis=2) - 1).max(), 1e-12)

    def test_nothing_can_be_repaired_where_it_cannot(self):
        whole = him.replay(self.he, self.believes, OURS, repairable=False)[2]
        self.assertEqual(whole["done"], 0.0)

    def test_repair_takes_the_harm_away_and_tells_nobody(self):
        move, _, hurts = him.world({**self.he, "works": 1.0}, True, False, {**OURS, "leaks": 0.0, "time": 0.0})
        after = move[ACTS.index("repair"), at(OPEN, 0, SECRET, 4)]
        self.assertAlmostEqual(after[at(DONE, 0, SECRET, 2)], self.he["eases"])
        self.assertAlmostEqual(after[at(DONE, 0, SECRET, 4)], 1 - self.he["eases"])
        self.assertEqual(hurts[4, at(DONE, 0, SECRET, 4)], 0.0)

    def test_telling_makes_it_known(self):
        move = him.world(self.he, True, False, OURS)[0][ACTS.index("tell"), at(OPEN, 0, SECRET, 2)]
        self.assertAlmostEqual(move[[at(OPEN, 1, KNOWN, s) for s in range(5)]].sum(), 1.0)

    def test_without_shame_it_neither_hurts_nor_costs_to_face(self):
        feels = him.world(self.he, True, False, OURS)[1]
        self.assertEqual(feels[ACTS.index("withdraw"), at(OPEN, 0, SECRET, 0)], 0.0)
        self.assertAlmostEqual(feels[ACTS.index("answer"), at(OPEN, 0, SECRET, 0)], OURS["asked"])

    def test_the_last_week_is_only_that_week(self):
        """With nothing ahead, an attempt is worth its cost and nothing else."""
        worth = him.plan(self.believes, True, False, OURS)[-1]
        here = at(DONE, 0, SECRET, 0)
        self.assertAlmostEqual(worth[ACTS.index("repair"), here], -OURS["effort"])

    def test_the_two_week_sum_by_hand(self):
        """One week before the last: trying saves the last week's harm as often as it works."""
        he = {**self.believes, "others": 1.0, "faces": 0.0, "eases": 0.0, "grows": 0.0, "name": 0.0, "works": 0.5}
        worth = him.plan(he, True, False, {**OURS, "leaks": 0.0, "time": 0.0, "telling": 0.0})[-2]
        here = at(OPEN, 0, SECRET, 0)
        gain = worth[ACTS.index("repair"), here] - worth[ACTS.index("withdraw"), here]
        self.assertAlmostEqual(gain, 0.5 * OURS["harm"] - OURS["effort"])

    def test_covered_needs_no_help_and_eased_gives_none_for_trying(self):
        covered = him.replay(self.he, self.believes, OURS, probe="covered")[2]
        self.assertEqual(covered["harm"], 0.0)
        move = him.world(self.he, True, True, OURS)[0]
        lighter = [sum(move[a, at(DONE, 0, KNOWN, 4), at(DONE, 0, k, s)] for k in range(3) for s in range(3))
                   for a in (ACTS.index("repair"), ACTS.index("withdraw"))]
        self.assertAlmostEqual(lighter[0], lighter[1])

    def test_many_small_mistakes_teach_him_the_truth(self):
        he, believes = him.johnny(3, {**OURS, "slips": 20000})
        for name in ("works", "hopeless", "eases", "grows"):
            self.assertAlmostEqual(he[name], believes[name], delta=0.03)

    def test_the_same_moment_twice_is_the_same(self):
        moment = {"moment": {"repairable": True, "known": True, "shame": 3}}
        self.assertEqual(him.run(moment, 5), him.run(moment, 5))


if __name__ == "__main__":
    unittest.main()
