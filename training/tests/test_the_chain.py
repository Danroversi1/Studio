import unittest

from sims import the_chain

STILL = {"rely": 0.0, "aside": 0.0, "check": 0.0}
SHAKY, SOUND = 0.0, 1.0


def rows(shaky, wrong=1.0, act="rely", note=99.0):
    draws = [({**STILL, act: 99.0}, note, 0.0) for _ in the_chain.LINKS]
    return [(shaky, wrong, draws)] * (the_chain.PAST + the_chain.SCORED)


class TheChainTest(unittest.TestCase):
    def play(self, plan, **kw):
        return the_chain.play(plan, the_chain.NUMBERS, **{"checks": True, "personally": False, "always": None, **kw})

    def test_a_note_passed_by_everyone_arrives(self):
        got = self.play(rows(SHAKY))
        self.assertEqual((got["arrived"], got["unwarned"]), (100, 0))

    def test_what_johnny_leaves_out_is_blamed_on_nobody_else(self):
        got = self.play(rows(SHAKY, note=-99.0))
        self.assertEqual((got["unwarned"], got["dropped_johnny"], got["dropped_jacques"]), (100, 100, 0))

    def test_a_check_stops_a_wrong_finding(self):
        self.assertEqual(self.play(rows(SHAKY, wrong=0.0, act="check"))["stopped"], 100)

    def test_sound_findings_need_no_note(self):
        self.assertEqual(self.play(rows(SOUND))["unwarned"], 0)


if __name__ == "__main__":
    unittest.main()
