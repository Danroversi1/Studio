import unittest

from sims import at_work

LEVEL = {"rely": 0.0, "aside": 0.0, "check": 0.0}
PAIR = {"wrong": 4.0, "check": 0.15}


class AtWorkTest(unittest.TestCase):
    def test_doubt_leads_to_a_check_and_without_one_to_setting_aside(self):
        self.assertEqual(at_work.choose(0.5, PAIR, at_work.NUMBERS, True, LEVEL), "check")
        self.assertEqual(at_work.choose(0.5, PAIR, at_work.NUMBERS, False, LEVEL), "aside")

    def test_checks_wear_down_only_a_teller_who_takes_them_personally(self):
        rows = [(0.0, {**LEVEL, "check": 99.0})] * (at_work.PAST + at_work.AFTER)
        rows[:at_work.PAST] = [(0.0, {**LEVEL, "rely": 99.0})] * at_work.PAST
        job, personal = (at_work.play(rows, PAIR, at_work.NUMBERS, True, t) for t in ("the job", "personally"))
        self.assertEqual(job["commitment"], 100)
        self.assertLess(personal["commitment"], 100)


if __name__ == "__main__":
    unittest.main()
