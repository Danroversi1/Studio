import unittest

from sims import responsibility as r

ROWS = r.PAST + r.WAIT + r.LOOKING + 1 + r.AFTER
RELY = {"rely": 999.0, "aside": 0.0, "check": 0.0}
CHOICE = {"silent": 0.5, "note": 0.0, "hold": 0.0}


def rows(kinds=(0.0,), shaky=0.0, look=0.0):
    """Every finding is misread by nobody, wrong if shaky, and relied on, and warnings are passed on."""
    return [(shaky, 0.0, 1.0, kinds[i % len(kinds)], look, CHOICE, [(RELY, 99.0, 0.0)] * 3) for i in range(ROWS)]


def play(plan, **how):
    return r.play(plan, r.NUMBERS, **how)


class ResponsibilityTest(unittest.TestCase):
    def test_the_crash_is_the_first_wrong_finding_he_kept_quiet_about(self):
        self.assertEqual(play(rows())["no_crash"], 0)
        self.assertEqual(play(rows(shaky=1.0))["no_crash"], 1)

    def test_fear_sends_him_to_the_records(self):
        self.assertEqual(play(rows(look=0.0))["looked_after"], 1)
        self.assertEqual(play(rows(look=0.9999))["looked_after"], r.LOOKING + 1)

    def test_without_responsibility_nothing_changes(self):
        got = play(rows())
        self.assertEqual((got["harm"], got["warns_late"], got["held_late"]), (r.AFTER, 0, 0))

    def test_responsibility_ends_his_silence_about_every_kind(self):
        got = play(rows(kinds=(0.0, 1.0)), responsibility=1.0)
        self.assertEqual(got["harm_same"] + got["harm_new"], got["harm"])
        self.assertLess(got["harm_new"], 3)

    def test_punishment_only_ends_the_silence_it_was_for(self):
        got = play(rows(kinds=(0.0, 1.0)), punished=True)
        self.assertLess(got["harm_same"], 3)
        self.assertEqual(got["harm_new"], r.AFTER / 2)

    def test_shame_makes_him_hold_back_and_breaks_his_faith_in_himself(self):
        got = play(rows(), doubts=True)
        self.assertGreater(got["held_soon"], 50)
        self.assertEqual(play(rows())["trusts_himself_late"], 100)


if __name__ == "__main__":
    unittest.main()
