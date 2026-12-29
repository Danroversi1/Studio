import unittest

import numpy as np

from sims import it_reaches_mr_x as mrx

N = dict(mrx.OURS)
P, G, H = np.array([0.2]), np.array([4.0]), np.array([5.0])
NOBODY = np.array([[1.0], [0.0], [0.0]])


class ItReachesMrXTest(unittest.TestCase):
    def test_with_no_rival_it_is_the_plain_sum(self):
        leave, go, tried = mrx.worths(P, G, H, NOBODY, N)[:, 0]
        self.assertAlmostEqual(leave, 0)
        self.assertAlmostEqual(go, 0.8 * 4 - 0.2 * 5)
        self.assertAlmostEqual(tried, 0.8 * 0.95 * 4 - 0.2 * 0.05 * 5 - 0.6)

    def test_a_rival_who_goes_makes_waiting_worth_less(self):
        rushes = np.array([[0.0], [1.0], [0.0]])
        alone, raced = (mrx.worths(P, G, H, o, N)[:, 0] for o in (NOBODY, rushes))
        self.assertLess(raced[2] - raced[1], alone[2] - alone[1])

    def test_a_sure_failure_is_left_alone_or_tried(self):
        self.assertNotEqual(np.argmax(mrx.worths(np.array([0.95]), G, H, NOBODY, N)[:, 0]), 1)

    def test_good_people_saying_yes_is_a_bad_sign(self):
        """After a failure. Nobody tells him so: he counts how his own mended ones turned out."""
        k = [mrx.learned(np.random.default_rng(i), 0.1, N) for i in range(200)]
        self.assertGreater(np.mean([x["yes"] for x in k]), np.mean([x["crash"] for x in k]) + 0.1)

    def test_he_doesnt_know_whether_he_is_the_exception(self):
        a, b = (mrx.run({"ours": {"exception": e}}, 5) for e in (False, True))
        self.assertEqual([a[f"x_goes_{w}"] for w in mrx.WAYS], [b[f"x_goes_{w}"] for w in mrx.WAYS])

    def test_kept_means_kept(self):
        out = mrx.run({}, 6)
        self.assertEqual(out["x_leaves_kept"], 100.0)
        self.assertEqual(out["harm_x_kept"], 0.0)

    def test_same_seed_same_result(self):
        self.assertEqual(mrx.run({}, 5), mrx.run({}, 5))


if __name__ == "__main__":
    unittest.main()
