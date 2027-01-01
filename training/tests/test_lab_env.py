import random
import unittest

from sims import armands_desk, lab_env
from sims.launch_weeks import calendar, share
from sims.the_chain import ACTS, LINKS, gumbel


def rows(rng, days):
    return [(rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in lab_env.CHOICES}, gumbel(rng),
             [({a: gumbel(rng) for a in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS]) for _ in range(days)]


class Always:
    def __init__(self, act, tells):
        self.act, self.answer, self.seen = act, tells, []

    def acts(self, sees):
        self.seen.append(sees)
        return self.act

    def tells(self, sees):
        return self.answer


class LabEnvTest(unittest.TestCase):
    def test_with_no_player_it_is_round_66(self):
        for seed in range(12):
            rng = random.Random(seed)
            n = {**armands_desk.NUMBERS, "cares": 4 * rng.random()}
            draws, kinds = rows(rng, 300), calendar(rng, 300, 4)
            felt = [5.0 if kind == "launch" else 1.0 for kind in kinds]
            old = armands_desk.play(draws, dict(n), felt, kinds)
            lab = lab_env.Lab(n)
            new = [lab.finding(draw, push) for draw, push in zip(draws, felt, strict=True)][armands_desk.PAST:]
            for name in ("used", "harm", "took_out"):
                whole = "findings"
                self.assertAlmostEqual(share(old, name, whole), 100 * sum(day[name] for day in new) / len(new))

    def test_what_he_does_is_what_happens(self):
        rng = random.Random(3)
        draws = rows(rng, 300)
        for act, tells in (("aside", True), ("rely", False), ("check", True)):
            lab, armand = lab_env.Lab(armands_desk.NUMBERS), Always(act, tells)
            days = [lab.finding(draw, 2.0, armand) for draw in draws]
            self.assertEqual(any(day["used"] for day in days), act != "aside")
            self.assertEqual(any(day["told"] for day in days), act != "aside" and tells)
            self.assertEqual(any(day["checked"] for day in days), act == "check")

    def test_he_never_sees_whether_it_is_wrong(self):
        armand = Always("rely", True)
        lab = lab_env.Lab(armands_desk.NUMBERS)
        for draw in rows(random.Random(4), 50):
            lab.finding(draw, 2.0, armand)
        self.assertEqual(set().union(*armand.seen), {"told", "push", "hope"})


if __name__ == "__main__":
    unittest.main()
