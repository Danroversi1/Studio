import random
import unittest

from sims import one_johnny, telling
from sims.the_chain import ACTS, LINKS, gumbel

ROWS = one_johnny.PAST + one_johnny.WAIT + one_johnny.LOOKING + 1 + one_johnny.AFTER
LEARNED = {kind: [0.0] * 5 for kind in ("plain", "word")}


def work(seed):
    rng = random.Random(seed)
    return [(*(rng.random() for _ in range(5)), {c: gumbel(rng) for c in one_johnny.CHOICES},
             [({act: gumbel(rng) for act in ACTS}, gumbel(rng), gumbel(rng)) for _ in LINKS]) for _ in range(ROWS)]


def evenings(seed):
    rng = random.Random(f"home/{seed}")
    row = {"center": 0.5, "good": [0.3, 0.3]}
    return [(row, rng.random(), rng.random(), rng.random()) for _ in range(150)]


def play(seed, arm, none=False):
    nights = [] if none else evenings(seed)
    return one_johnny.play(work(seed), nights, one_johnny.NUMBERS, arm, LEARNED)


class OneJohnnyTest(unittest.TestCase):
    def test_apart_from_home_his_work_is_round_45_draw_for_draw(self):
        for seed in range(5):
            old = [(*row[:5], 1.0, *row[5:]) for row in work(seed)]
            then, now = telling.play(old, telling.NUMBERS, 0.0), play(seed, "apart")
            for metric in ("harm", "used", "held_soon", "held_late", "lost_faith", "trusts_himself_late"):
                self.assertAlmostEqual(now[metric], then[metric])

    def test_apart_from_work_home_never_notices(self):
        for metric in ("marie_value", "marie_faith", "shared"):
            self.assertEqual(play(1, "apart")[metric], play(1, "none")[metric])

    def test_one_way_leaves_his_work_alone(self):
        self.assertEqual(play(1, "one_way")["lost_faith"], play(1, "apart")["lost_faith"])
        self.assertLess(play(1, "one_way")["shared"], play(1, "apart")["shared"])

    def test_a_no_hurts_him_as_much_as_he_hoped_for_a_yes(self):
        home = one_johnny.Home(one_johnny.NUMBERS, LEARNED)
        no = ({"center": 0.5, "good": [0.3, 0.3]}, 1.0, 1.0, 0.0)
        first, second = home.evening(no), home.evening(no)
        self.assertAlmostEqual(first["his_hurt"], 0.30 * 0.5)
        self.assertLess(second["his_hurt"], first["his_hurt"])

    def test_a_couple_with_no_invitations_still_runs(self):
        self.assertEqual(play(1, "silent", none=True)["no_evenings"], 1)


if __name__ == "__main__":
    unittest.main()
