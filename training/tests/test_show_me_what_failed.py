import unittest

import numpy as np

from sims import show_me_what_failed as smw
from sims.it_reaches_mr_x import worths

N = dict(smw.OURS)


def settle_from(x, a, thirds, start, rounds=400):
    """The same answering of each other as in round 118, from another beginning."""
    sx, sa = (np.tile(np.array(start, float)[:, None], (1, 3)) for _ in range(2))
    for i in range(rounds):
        for who, me, other in ((0, x, sa), (1, a, sx)):
            v = worths(*me, other[:, thirds], N)
            soft = np.exp((v - v.max(0)) / 0.1)
            soft /= soft.sum(0)
            now = np.stack([soft[:, thirds == t].mean(1) for t in range(3)], 1)
            if who == 0:
                sx = sx + (now - sx) / (1 + i / 4)
            else:
                sa = sa + (now - sa) / (1 + i / 4)
    return sx, sa


class ShowMeWhatFailedTest(unittest.TestCase):
    def test_every_message_is_one_of_those_that_can_come(self):
        for kind in ("word", "record", "page"):
            self.assertTrue(np.allclose(smw.speaks(kind, N).sum(1), 1))

    def test_a_proof_that_settles_nothing_leaves_him_where_he_was(self):
        him = smw.learns(np.random.default_rng(1), {**N, "messages": 10 ** 7})
        self.assertAlmostEqual(smw.expects(him, "record", 3, N), float(him["often"] @ him["harm"]), 2)

    def test_what_he_is_shown_moves_him_the_right_way(self):
        men = [smw.learns(np.random.default_rng(i), N) for i in range(200)]
        p = [np.mean([smw.expects(m, "page", k, N) for m in men]) for k in range(3)]
        self.assertGreater(p[0], p[1])
        self.assertGreater(p[1], p[2])

    def test_the_race_settles_in_the_same_place_from_any_beginning(self):
        rng = np.random.default_rng(3)
        k = 300
        g, h = 3 * np.exp(rng.normal(0, 0.6, k)), 5 * np.exp(rng.normal(0, 0.4, k))
        thirds = np.searchsorted(np.quantile(g, [1 / 3, 2 / 3]), g)
        x, a = (rng.uniform(0.05, 0.6, k), g, h), (rng.choice(N["armand"], k), g, h)
        ends = [settle_from(x, a, thirds, s) for s in ((0.98, 0.01, 0.01), (0.01, 0.98, 0.01), (0.01, 0.01, 0.98))]
        for sx, sa in ends[1:]:
            self.assertTrue(np.allclose(sx, ends[0][0], atol=0.03))
            self.assertTrue(np.allclose(sa, ends[0][1], atol=0.03))

    def test_the_reasons_add_up(self):
        for s in range(110000, 110010):
            out = smw.run({}, s)
            self.assertAlmostEqual(sum(out[f"why_{k}"] for k in ("race", "proof", "either", "both", "never")),
                                   out["goes_record_same"])

    def test_every_life_gives_the_same_numbers(self):
        self.assertTrue(all(set(smw.run({}, s)) == set(smw.run({}, 1)) for s in range(2, 12)))

    def test_same_seed_same_result(self):
        self.assertEqual(smw.run({}, 5), smw.run({}, 5))


if __name__ == "__main__":
    unittest.main()
