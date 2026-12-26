import random
import unittest

from sims import inner_lives, the_chain
from sims.the_chain import ACTS, LINKS, gumbel

ROWS = inner_lives.PAST + inner_lives.WAIT + inner_lives.LOOKING + 1 + inner_lives.AFTER
JACQUES = the_chain.LINKS[0][2]
STILL = dict.fromkeys(ACTS, 0.0)


def rows(seed):
    rng = random.Random(seed)
    return [(*(rng.random() for _ in range(4)), tuple(rng.random() for _ in inner_lives.MEN),
             {c: gumbel(rng) for c in inner_lives.CHOICES},
             [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS]) for _ in range(ROWS)]


def play(seed, *who, **how):
    return inner_lives.play(rows(seed), inner_lives.NUMBERS, who, **how)


class InnerLivesTest(unittest.TestCase):
    def test_a_man_who_does_not_take_it_on_never_doubts_himself(self):
        got = play(1, "jacques")
        self.assertEqual((got["johnny_doubts"], got["armand_doubts"]), (0, 0))

    def test_responsibility_makes_jacques_ask(self):
        man = inner_lives.Man(inner_lives.NUMBERS)
        choose = lambda: inner_lives.listens(man, 0.95, JACQUES, inner_lives.NUMBERS, False, STILL)
        self.assertEqual(choose(), "rely")
        man.finds_out(1.0)
        man.hurt = 0.0
        self.assertEqual(choose(), "check")
        man.hurt = 9.0
        self.assertEqual(choose(), "aside")

    def test_a_share_weighs_less(self):
        whole, third = inner_lives.Man(inner_lives.NUMBERS), inner_lives.Man(inner_lives.NUMBERS)
        whole.finds_out(1.0)
        third.finds_out(1 / 3)
        self.assertAlmostEqual(whole.hurt, 3 * third.hurt)

    def test_armand_taking_the_pressure_off_stays_in_that_story(self):
        before = dict(inner_lives.NUMBERS)
        play(1, "armand")
        self.assertEqual(inner_lives.NUMBERS, before)

    def test_every_finding_ends_somewhere(self):
        for who in ((), ("johnny",), inner_lives.MEN):
            got = play(2, *who)
            stopped = got["used"] + sum(got[f"{name}_stops"] for name in inner_lives.MEN)
            self.assertLessEqual(stopped, 100 + 1e-9)


if __name__ == "__main__":
    unittest.main()
