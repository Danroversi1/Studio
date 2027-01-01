import unittest

from sims import one_johnny, who_asks
from tests.test_one_johnny import LEARNED, evenings, work

NEVER = {"helps": 1.0, **dict.fromkeys(who_asks.FRIENDS, (1.0, 1.0))}
ALWAYS = {"helps": 1.0, **dict.fromkeys(who_asks.FRIENDS, (0.0, 0.0))}


def play(seed, *asking, luck=ALWAYS, already=(0.0, 0.0), nights=True, **numbers):
    findings = work(seed)
    return who_asks.play(findings, evenings(seed) if nights else [], {**who_asks.NUMBERS, **numbers}, asking,
                         LEARNED, already, [luck] * len(findings))


class WhoAsksTest(unittest.TestCase):
    def test_if_nobody_asks_it_is_round_46s_silent_johnny(self):
        for seed in range(5):
            then = one_johnny.play(work(seed), evenings(seed), one_johnny.NUMBERS, "silent", LEARNED)
            for now in (play(seed), play(seed, *who_asks.FRIENDS, luck=NEVER)):
                for metric in ("lost_faith", "held_late", "used", "marie_value", "marie_faith", "shared"):
                    self.assertAlmostEqual(now[metric], then[metric])

    def test_he_can_refuse_to_open_up(self):
        self.assertEqual(play(1, *who_asks.FRIENDS, opens=0.0)["told"], 0)

    def test_the_newscaster_needs_no_sign(self):
        got = play(1, "newscaster")
        self.assertEqual((got["first_newscaster"], got["told_after"]), (100, 9))

    def test_marie_only_asks_once_her_faith_is_gone(self):
        self.assertEqual(play(1, "marie", limit=1e9)["told"], 0)

    def test_the_newscaster_airs_it_only_if_it_turns_him_away(self):
        self.assertEqual(play(1, "newscaster", already=(0.0, 0.0))["aired"], 0)
        self.assertEqual(play(1, "newscaster", already=(0.0, 0.99))["aired"], 100)

    def test_one_person_at_most_is_first(self):
        for seed in range(5):
            got = play(seed, *who_asks.FRIENDS)
            self.assertEqual(sum(got[f"first_{who}"] for who in who_asks.FRIENDS), got["told"])

    def test_with_no_home_marie_never_asks(self):
        self.assertEqual(play(1, "marie", nights=False)["told"], 0)


if __name__ == "__main__":
    unittest.main()
