import unittest

from sims import the_trace

ROWS = the_trace.PAST + the_trace.WAIT + 1 + the_trace.LONGEST + the_trace.AFTER
STILL = {"rely": 0.0, "aside": 0.0, "check": 0.0}
SHAKY, SOUND = 0.0, 1.0


def rows(shaky, wrong=1.0, note=-99.0):
    return [(shaky, wrong, [({**STILL, "rely": 999.0}, note, 0.0)] * 3)] * ROWS


def play(plan, *how, **kw):
    return the_trace.play(plan, the_trace.NUMBERS, *how, **kw)


class TheTraceTest(unittest.TestCase):
    def test_an_accident_is_a_wrong_finding_he_passed_on_in_silence(self):
        self.assertEqual(play(rows(SHAKY, wrong=0.0), None)["no_accident"], 0)
        self.assertEqual(play(rows(SHAKY), None)["no_accident"], 1)
        self.assertEqual(play(rows(SOUND), None)["no_accident"], 1)

    def test_resolving_starts_when_he_finds_the_draft(self):
        self.assertEqual(play(rows(SHAKY, wrong=0.0), "later", resolves=True)["notes_late"], 100)
        self.assertEqual(play(rows(SHAKY, wrong=0.0), None, resolves=True)["notes_late"], 0)

    def test_he_blames_his_silence_only_once_he_remembers(self):
        n = {**the_trace.NUMBERS, "blame": 20.0, "wound": 0.0}
        plan = rows(SHAKY, wrong=0.0, note=-1.0)
        self.assertEqual(the_trace.play(plan, n, None)["notes_late"], 0)
        self.assertEqual(the_trace.play(plan, n, "later", forgets_again=True)["notes_late"], 0)
        self.assertGreater(the_trace.play(plan, n, "later")["notes_late"], 50)

    def test_what_follows_is_the_same_length_however_late_he_finds_it(self):
        for until in (5, the_trace.LONGEST):
            the_trace.run({"finds": "later", "dial": ["until", until]}, 90100)


if __name__ == "__main__":
    unittest.main()
