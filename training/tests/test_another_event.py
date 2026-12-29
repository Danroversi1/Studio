import unittest

import numpy as np

from sims import another_event as m


class AnotherEvent(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.n = {**m.OURS, "people": 1000, "lives": 1500, "times": 12}
        rng = np.random.default_rng(5)
        cls.starts = m.inherited(rng, cls.n)
        cls.worth, cls.sure = m.learns(rng, cls.starts, cls.n)

    def go(self, solved, cause, when=12, k=400, **how):
        start = {x: v[:1].repeat(k) for x, v in self.starts.items()}
        n = {**self.n, **how.pop("change", {})}
        return m.live(np.random.default_rng(7), start, np.full(k, solved), n, self.worth, cause=cause, when=np.full(k, when), **how)

    def test_nobody_can_tell_the_two_causes_apart_when_it_happens(self):
        a, b = self.go(True, m.THING), self.go(True, m.ELSEWHERE)
        for i in range(12 // self.n["every"] + 1):
            for x, y in zip(a["path"][i], b["path"][i], strict=True):
                np.testing.assert_array_equal(x, y)
        np.testing.assert_allclose(a["harm"][:13], b["harm"][:13], rtol=0.03)   # nearly all places have it
        again = [self.go(True, c, act=0, k=4000)["came"].mean() for c in (m.THING, m.ELSEWHERE)]
        self.assertAlmostEqual(*again, delta=0.15)

    def test_nothing_happens_if_nothing_is_sent(self):
        r = self.go(True, -1)
        self.assertEqual(r["came"].max(), 0)
        self.assertEqual(r["blow"].max(), 0)

    def test_what_he_did_not_solve_comes_again(self):
        self.assertGreater(self.go(False, -1, act=0)["came"].mean(), 2)

    def test_taking_it_out_ends_what_came_from_it_and_not_what_came_from_elsewhere(self):
        thing, other = (self.go(True, c, act=1, change={"hands": 1e9}) for c in (m.THING, m.ELSEWHERE))
        self.assertEqual(thing["came"].max(), 0)
        self.assertGreater(other["came"].mean(), 1)

    def test_a_kept_way_stays_kept(self):
        self.assertLessEqual(self.go(True, -1, act=0, keeps=0.2)["left"].max(), 0.8 + 1e-9)

    def test_reliance_stays_below_its_limit(self):
        n = self.n
        r = self.go(True, m.ELSEWHERE, when=40, act=0)
        self.assertLessEqual(r["blow"].max(), n["most"] + 1e-9)

    def test_it_is_suspected_less_the_longer_it_was_quiet(self):
        self.assertGreater(self.sure[1, 0], self.sure[1, 3])


if __name__ == "__main__":
    unittest.main()
