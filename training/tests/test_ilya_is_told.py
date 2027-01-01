import unittest

import numpy as np

from sims import ilya_is_told as ilya

N = dict(ilya.OURS)


class IlyaIsToldTest(unittest.TestCase):
    def test_if_it_can_only_have_been_his_page_the_full_truth_adds_nothing(self):
        likely, guess = ilya.news(np.array([0]), 1, 0, N)
        self.assertTrue(np.allclose(likely["partial"], likely["full"]))
        self.assertAlmostEqual(guess, 1.0)

    def test_if_every_page_fails_twice_as_often_his_page_says_nothing_about_it(self):
        """GPT's second world: the same factor for all pages leaves the comparison as it was."""
        n = {**N, "passed": 0.1, "others": 0.1, "hard": 0.2}
        likely, _ = ilya.news(np.array([0, 1]), 5, 0, n)
        self.assertAlmostEqual(likely["full"][0], likely["full"][2])

    def test_it_was_always_a_page_that_he_had_passed(self):
        rng = np.random.default_rng(1)
        for _ in range(50):
            _, read, johnny, family, _ = ilya.life(rng, N)
            self.assertIn(family, read)
            self.assertGreaterEqual(johnny, len(read))

    def test_nobody_listens_nothing_changes(self):
        out = ilya.run({"ours": {"listens": 0.0}}, 3)
        self.assertAlmostEqual(out["harm_full"], out["harm_silence"])
        self.assertAlmostEqual(out["asking_brings"], 0.0)

    def test_finding_out_at_once_is_the_same_as_being_told(self):
        """And what he knows already doesn't move him a second time."""
        rng = np.random.default_rng(2)
        q = ilya.asks(rng, 60, 1, N)
        likely, _ = ilya.news(np.array([0, 1]), 6, 0, N)
        prior = np.array([0.8, 0.1, 0.1])
        told = ilya.follow(q, ilya.weigh(prior, likely["full"], 1.3), np.ones(3), 1.3, 999, N)
        found = ilya.follow(q, ilya.weigh(prior, likely["silence"], 1.3), likely["full"] / likely["silence"], 1.3, 0, N)
        self.assertTrue(np.allclose(told, found))

    def test_what_he_never_saw_cant_change_what_he_expects(self):
        """The same past to look at: alike and unseen differ only in what Ilya then does."""
        a, b = (ilya.run({"ours": {"past": p}}, 7) for p in ("alike", "unseen"))
        self.assertEqual(a["he_expects_full_brings"], b["he_expects_full_brings"])
        self.assertEqual(a["learned_says_full"], b["learned_says_full"])
        self.assertEqual(set(a), set(b))

    def test_same_seed_same_result(self):
        self.assertEqual(ilya.run({}, 5), ilya.run({}, 5))


if __name__ == "__main__":
    unittest.main()
