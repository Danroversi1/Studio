import unittest

import numpy as np

from sims import each_fix
from sims import who_is_left as m


class WhoIsLeft(unittest.TestCase):
    def state(self, n, wide, broken, lean=1.0, hidden=False):
        k = 400
        return {"wide": np.full(k, wide), "broken": np.full(k, broken), "lean": np.full(k, lean), "hidden": np.full(k, hidden), "due": np.zeros(k)}

    def go(self, s, act, n, months=4):
        return m.term(np.random.default_rng(3), s, np.full(400, act), np.ones(400, bool), n, months)

    def test_with_hands_without_end_it_is_round_131(self):
        n = {**m.OURS, "hands": 1e9, "people": 600, "rounds": 25}
        ours, theirs = (x.learns(np.random.default_rng(1), n) for x in (m, each_fix))
        np.testing.assert_allclose(ours, theirs, atol=1e-9)
        for beyond in (True, False):
            a, b = (x.chain(np.random.default_rng(2), theirs, beyond, n) for x in (m, each_fix))
            for i in range(3):
                np.testing.assert_allclose(a[i], b[i], atol=1e-9)

    def test_whoever_holds_people_up_cannot_take_it_out(self):
        same, crew = {**m.OURS, "heals": 0.0}, {**m.OURS, "heals": 0.0, "shared": 0.0}
        self.assertEqual(self.go(self.state(same, 1.0, 1.0), 4, same)[0]["wide"].min(), 1.0)
        self.assertEqual(self.go(self.state(crew, 1.0, 1.0), 4, crew)[0]["wide"].max(), 0.0)

    def test_nobody_hit_and_the_two_are_the_same(self):
        same, crew = m.OURS, {**m.OURS, "shared": 0.0}
        a, b = (self.go(self.state(n, 1.0, 0.0), 4, n) for n in (same, crew))
        np.testing.assert_array_equal(a[1], b[1])

    def test_an_order_lasts_until_somebody_repairs(self):
        n = {**m.OURS, "hands": 0.1, "shared": 0.0, "leans": 0.0}
        s = self.go(self.state(n, 1.0, 0.0), 4, n)[0]
        self.assertAlmostEqual(s["wide"].mean(), 0.6)
        self.assertAlmostEqual(self.go(s, 0, n)[0]["wide"].mean(), 0.2)
        self.assertEqual(self.go(s, 3, n)[0]["due"].max(), 0.0)

    def test_the_price_is_paid_for_what_is_gone(self):
        n = {**m.OURS, "strikes": 0.0, "shared": 0.0}
        self.assertAlmostEqual(self.go(self.state(n, 0.4, 0.0), 4, n)[1].mean(), 0.4 * n["back"])


if __name__ == "__main__":
    unittest.main()
