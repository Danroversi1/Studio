import unittest

import numpy as np

from sims import looks_ahead as L

WARNING = {"problem": "warning", "tries": 100000}
REPAIR = {"problem": "repair", "lives": 10000}


class LooksAheadTest(unittest.TestCase):
    def test_the_best_repairs_are_those_gpt_worked_out(self):
        for later, sees, cost, first, last in ((False, True, 53.669505, 1, 61), (False, False, 66.872326, 1, 43),
                                               (True, True, 32.413405, 21, 61), (True, False, 41.852116, 40, 43)):
            found = L.best_repair(later, sees)
            self.assertAlmostEqual(found[0], cost, places=5)
            self.assertEqual(found[1:], (first, last))

    def test_the_forward_account_agrees_with_the_backward_one(self):
        for later, first in ((False, 1), (True, 21)):
            plan = np.zeros((L.DAYS, 4), int)
            plan[first - 1:61, 3] = 1
            cost, _ = L.repair_account(plan, {"report": "planted", "later": later})
            self.assertAlmostEqual(cost, L.best_repair(later)[0], places=9)

    def test_lives_lived_by_the_plan_cost_what_the_account_says(self):
        rng, plan = np.random.default_rng(1), np.zeros((L.DAYS, 4), int)
        plan[:61, 3] = 1
        lives, total = 40000, 0.0
        failure = np.ones(lives, bool)
        for day in range(L.DAYS):
            good = rng.random(lives) < 0.5
            does, luck = plan[day][failure * 2 + good] == 1, rng.random(lives)
            total += (failure + L.REPAIR * does).mean()
            failure = np.where(failure, ~(does & (luck < np.where(good, L.GOOD, L.BAD))), luck < L.FAILS)
        self.assertAlmostEqual(total, L.repair_account(plan, {"report": "planted"})[0], delta=0.5)

    def test_the_account_of_the_best_warning(self):
        plan = np.zeros((2, 6), int)
        plan[1][L.RELEASED + 1] = 1
        money, wrong, checks, warnings, *_ = L.warning_account(plan, "planted")
        np.testing.assert_allclose((money, wrong, checks, warnings), (680, 120, 0, 500))
        np.testing.assert_allclose(L.warning_account(plan, "noise")[:2], (672.5, 150))
        plan[0], plan[1] = L.CHECKS, 0
        np.testing.assert_allclose(L.warning_account(plan, "none")[:2], (650, 120))

    def test_tries_earn_what_the_account_says(self):
        _, last = L.warning_tries(np.random.default_rng(2), 400000, "planted")
        on = (last[0] == L.RELEASED + 1) & (last[1] == 1)  # not checked, the warning works, he warns
        self.assertAlmostEqual(last[2][on].mean(), 0.610, delta=0.01)
        self.assertAlmostEqual(last[3][on].mean(), 0.040, delta=0.005)

    def test_he_who_counts_only_today_never_repairs(self):
        for later in (False, True):
            row = L.run({**REPAIR, "report": "planted", "later": later, "looks": 0.0}, 1)
            self.assertEqual((row["ever_repairs"], row["cost"]), (0.0, 42.0 if later else 84.0))

    def test_nothing_in_todays_account_hints_at_a_repair(self):
        self.assertLess(L.run({**REPAIR, "report": "planted"}, 1)["hint_in_the_account"], 1e-9)

    def test_a_repair_that_does_nothing_is_not_learned(self):
        self.assertEqual(L.run({**REPAIR, "report": "planted", "broken": True}, 2)["ever_repairs"], 0.0)

    def test_the_warning_answers_to_the_report_and_the_price(self):
        for report in ("planted", "reversed"):
            row = L.run({**WARNING, "tries": 400000, "report": report}, 3)
            self.assertEqual((row["probes"], round(row["money"])), (100.0, 680))

    def test_a_warning_fitted_on_money_alone_finds_no_use_for_the_report(self):
        self.assertEqual(round(L.run({**WARNING, "report": "planted", "before": True}, 3)["money"]), 650)


if __name__ == "__main__":
    unittest.main()
