import unittest

from trainloop.learn import search

TARGET = (1.5, -0.5, 0.75)


def near(weights, story):
    return -sum((w - t - story) ** 2 for w, t in zip(weights, TARGET, strict=True))


class LearnTest(unittest.TestCase):
    def test_it_finds_a_known_best_and_does_so_again(self):
        first = search(near, 3, [-0.1, 0.0, 0.1], [0.0], generations=20)
        self.assertGreater(first[1][-1], -0.02)
        self.assertEqual(first, search(near, 3, [-0.1, 0.0, 0.1], [0.0], generations=20, workers=2))

    def test_it_returns_the_best_guess_on_the_check_stories(self):
        weights, curve = search(near, 3, [0.0], [0.0], generations=5)
        self.assertAlmostEqual(max(curve), near(weights, 0.0), places=4)


if __name__ == "__main__":
    unittest.main()
