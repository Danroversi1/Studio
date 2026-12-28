import random
import unittest

import numpy as np

from sims import who_asks_for_a_name as asks
from sims.who_asks_for_a_name import CASES, OURS, WHO

OPEN = dict.fromkeys(("open", "quiet", "means"), 1) | dict.fromkeys(WHO, 0)


class WhoAsksTest(unittest.TestCase):
    def setUp(self):
        self.wants = asks.people(random.Random(1))

    def test_a_name_prevents_nothing_when_it_is_too_late(self):
        for who in WHO:
            for case in CASES:
                if not case["open"]:
                    self.assertEqual(asks.comes_of(who, 1, case, self.wants, OURS)[0], 0.0)

    def test_without_a_name_nobody_is_exposed(self):
        for who in WHO:
            self.assertTrue(all(asks.comes_of(who, 0, case, self.wants, OURS)[1] == 0 for case in CASES))

    def test_the_newscaster_can_check_it_and_print_no_name(self):
        wants = {**self.wants, "newscaster": {"gain": 1.0, "waste": 1.0, "prints": 0.1, "spares": 0.9}}
        prevented, exposed, _ = asks.comes_of("newscaster", 1, OPEN, wants, OURS)
        self.assertGreater(prevented, 0)
        self.assertEqual(exposed, 0)

    def test_by_hand_for_armand(self):
        """Unsure he lets it run, sure he stops it: danger x the chance that he comes to know."""
        wants = {**self.wants, "armand": {"gain": 0.5, "waste": 1.0, "closes": 0.0, "house": 1.0}}
        prevented, exposed, worth = asks.comes_of("armand", 1, OPEN, wants, OURS)
        knows = 1 - 0.85 * 0.3
        self.assertAlmostEqual(prevented, 0.35 * knows)
        self.assertAlmostEqual(worth, 0.35 * knows * 0.5)
        self.assertEqual(exposed, 0)

    def test_what_he_cannot_see_does_not_change_his_answer(self):
        """The same past and another future: what they want changes only after what he remembers."""
        fits = asks.remembers(5, self.wants, OURS)
        again = asks.remembers(5, self.wants, OURS)
        self.assertTrue(all(np.array_equal(a, b) for a, b in zip(fits, again, strict=True)))
        for case in CASES:   # all he goes by is in the row, and the row holds nothing of what they want
            for who in WHO:
                self.assertEqual(set(np.unique(asks.row(who, case, OURS))) - {0.0, 0.5, 1.0}, set())

    def test_names_themselves_mean_nothing(self):
        """Two people with the same past, asked in the same case, get the same answer."""
        rows = [asks.row(who, OPEN, OURS) for who in ("armand", "family")]
        width = len(asks.sees("armand", OPEN))
        fit = np.arange(float(width * 4))
        fit[width:2 * width] = fit[3 * width:]
        self.assertAlmostEqual(rows[0] @ fit, rows[1] @ fit)

    def test_gpts_example_of_an_order(self):
        """Its two situations: the best order brings 0.04 a question, choosing freely 0.05."""
        d = np.tile(np.array([[0.12, -0.06, 0.03], [-0.06, 0.12, 0.03]]), (len(CASES) // 2, 1))
        self.assertAlmostEqual(max(asks.in_order(d, d)), 0.04)
        self.assertAlmostEqual(np.maximum(d, 0).mean(), 0.05)

    def test_knowing_everything_no_order_beats_choosing(self):
        for seed in range(20):
            got = asks.run({}, seed)
            self.assertGreaterEqual(got["knowing_over_order"], -1e-9)
            self.assertGreaterEqual(got["knowing_over_same"], -1e-9)
            self.assertGreaterEqual(got["knowing"], got["his"] - 1e-9)

    def test_who_was_never_met_so_is_not_remembered_so(self):
        never = asks.remembers(3, self.wants, OURS, lambda who, case: who == "armand" and case["open"])
        self.assertTrue(np.allclose(never[1][5 + 2], 0))   # nothing about Armand and what is still open


if __name__ == "__main__":
    unittest.main()
