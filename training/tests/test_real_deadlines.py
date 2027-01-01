import unittest

from sims import armands_desk, real_deadlines


class RealDeadlinesTest(unittest.TestCase):
    def test_it_is_round_66_at_another_push(self):
        for seed in range(90000, 90010):
            got = real_deadlines.run({"arm": "usual", "scale": "severe"}, seed)
            old = armands_desk.run({"arm": "usual", "dial": ["launch", real_deadlines.PUSHES["severe"]]}, seed)
            self.assertEqual({**got, "beyond": 0}, {**old, "beyond": 0})

    def test_beyond_is_nought_when_the_ratio_holds(self):
        got = real_deadlines.run({"arm": "usual", "scale": "severe", "push": 4.0}, 90001)
        calm = got["launch_harm"] - got["more_harm"]
        self.assertAlmostEqual(got["beyond"], got["launch_harm"] - 3 * calm)

    def test_the_heavier_benchmark_needs_the_harder_push(self):
        self.assertGreater(real_deadlines.PUSHES["severe"], real_deadlines.PUSHES["broad"])


if __name__ == "__main__":
    unittest.main()
