import importlib.util
import unittest

from sims import fresh_years, new_couples

PRIVATE = (new_couples.PRIVATE / "round12").is_dir() and (new_couples.PRIVATE / "round24/Orbit24").is_dir()
NUMPY = importlib.util.find_spec("numpy")


class NewCouplesTest(unittest.TestCase):
    def test_first_new_couple_is_above_every_number_used_before(self):
        self.assertGreater(new_couples.FIRST, 42_599)

    def test_nothing_is_learned_from_new_couples(self):
        state = {"memory": 1}
        self.assertEqual(new_couples.train({}, [51000], state), state)

    @unittest.skipUnless(PRIVATE and NUMPY, "needs the private files of rounds 12 to 24, and NumPy")
    def test_rebuilds_the_published_couples_exactly(self):
        published = fresh_years.ORIGINAL()[1]
        for seed in range(41000, 41600, 25):
            self.assertEqual(new_couples.couple(seed), published[seed], seed)

    @unittest.skipUnless(PRIVATE and NUMPY, "needs the private files of rounds 12 to 24, and NumPy")
    def test_refuses_a_couple_used_before(self):
        rows = new_couples.new_engine()[1]
        for seed in (41001, 42599):
            with self.assertRaisesRegex(ValueError, "used before"):
                rows[seed]


if __name__ == "__main__":
    unittest.main()
