import unittest

from sims import responsibility, telling

ROWS = telling.PAST + telling.WAIT + telling.LOOKING + 1 + telling.AFTER
RELY = {"rely": 999.0, "aside": 0.0, "check": 0.0}
CHOICE = {"silent": 0.5, "note": 0.0, "hold": 0.0}


def play(already=0.0, **how):
    """Every finding is shaky, wrong and read correctly, everyone relies on it, and warnings are passed on."""
    row = (0.0, 0.0, 1.0, 0.0, 0.0, 0.0, CHOICE, [(RELY, 99.0, 0.0)] * 3)
    return telling.play([row] * ROWS, telling.NUMBERS, already, **how)


class TellingTest(unittest.TestCase):
    def test_telling_nobody_is_round_44(self):
        old = [(*row[:5], *row[6:]) for row in [(0.0, 0.0, 1.0, 0.0, 0.0, 0.0, CHOICE, [(RELY, 99.0, 0.0)] * 3)] * ROWS]
        then = responsibility.play(old, telling.NUMBERS, responsibility=1.0, doubts=True)
        now = play()
        for metric in ("harm", "used", "held_soon", "held_late", "warns_late", "trusts_himself_late"):
            self.assertEqual(now[metric], then[metric])

    def test_marie_stays_unless_she_was_already_hurt(self):
        self.assertEqual(play(already=0.0, tells="marie")["turned_away"], 0)
        self.assertEqual(play(already=0.9, tells="marie")["turned_away"], 1)

    def test_company_shortens_his_doubt(self):
        self.assertLess(play(tells="marie")["lost_faith"], play()["lost_faith"])

    def test_a_friend_who_airs_it_is_no_company(self):
        self.assertEqual(play(tells="newscaster", then="airs")["with_him"], 0)

    def test_armand_acting_stops_every_wrong_finding(self):
        self.assertEqual(play(tells="armand", then="acts")["harm"], 0)

    def test_what_armand_does_stays_in_that_story(self):
        before = dict(telling.NUMBERS)
        play(tells="armand", then="acts")
        self.assertEqual(telling.NUMBERS, before)


if __name__ == "__main__":
    unittest.main()
