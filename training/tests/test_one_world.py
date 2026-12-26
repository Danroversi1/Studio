import random
import unittest

from sims import both_know, one_world
from sims.the_chain import ACTS, LINKS, gumbel
from tests.test_one_johnny import LEARNED, evenings


def play(seed, **arm):
    """The first story of this seed in which the crash comes about this way."""
    for tries in range(200):
        got = one_world.play(random.Random(f"{seed}/{tries}"), evenings(seed), one_world.NUMBERS,
                             {"names": "close", **arm}, LEARNED)
        if got:
            return got


class OneWorldTest(unittest.TestCase):
    def test_the_lab_is_round_50s_draw_for_draw(self):
        n = {**one_world.NUMBERS, **both_know.NUMBERS}
        for seed in range(12):
            rng = random.Random(seed)
            rows = [(rng.random(), rng.random(), rng.random(), {c: gumbel(rng) for c in one_world.CHOICES}, gumbel(rng),
                     [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS])
                    for _ in range(both_know.PAST + both_know.WAIT + both_know.AFTER + 1)]
            then = both_know.play(rows, n, {"johnny": 0.5, "jacques": 0.0})
            if then is None:
                continue
            lab, seen, crashed = one_world.Lab(n), [], False
            for i, row in enumerate(rows):
                if len(seen) == both_know.AFTER:
                    break
                got = lab.finding(row)
                if crashed:
                    seen.append(got)
                elif i >= both_know.PAST and got["crash"]:
                    crashed = True
                    lab.johnny.finds_out(0.5)
                    lab.jacques.finds_out(0.0)
            for metric in ("harm", "used", "held", "gave_in"):
                self.assertAlmostEqual(sum(100 * got[metric] for got in seen) / len(seen), then[metric])

    def test_if_he_opens_up_to_nobody_nobody_outside_learns_it_from_him(self):
        for seed in range(5):
            got = play(seed, opens=False)
            self.assertEqual((got["marie_never"], got["aired"]), (100, 0))

    def test_marie_told_on_the_first_day_never_hears_it_on_air(self):
        for seed in range(5):
            self.assertEqual(play(seed, tells_marie=1)["marie_from_johnny"], 100)

    def test_jacques_only_comes_round_if_his_part_was_left_out(self):
        for seed in range(5):
            self.assertEqual(play(seed, moved=True, names="all")["moved"], 0)
            got = play(seed, moved=True)
            self.assertEqual(got["moved"], got["aired"])


if __name__ == "__main__":
    unittest.main()
