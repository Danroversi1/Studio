import unittest

from sims import armand_learns


class Fixed:
    def __init__(self, act, tells):
        self.act, self.answer = act, tells

    def acts(self, sees):
        return self.act

    def tells(self, sees):
        return self.answer


class ArmandLearnsTest(unittest.TestCase):
    def test_a_story_is_the_same_twice(self):
        one, two = (armand_learns.Story(90001) for _ in range(2))
        self.assertEqual(one.lived(None), two.lived(None))
        self.assertEqual((one.launch, one.kinds), (two.launch, two.kinds))

    def test_a_given_push_changes_only_the_push(self):
        one, two = armand_learns.Story(90001), armand_learns.Story(90001, 3.0)
        self.assertEqual(one.rows, two.rows)
        self.assertEqual(two.launch, 3.0)
        self.assertTrue(1 <= one.launch <= 5)

    def test_harm_costs_him_only_at_a_price(self):
        days = armand_learns.Story(90001).lived(Fixed("rely", False))
        self.assertGreater(armand_learns.pays(days, 0, 0.5), armand_learns.pays(days, 10, 0.5))

    def test_a_late_check_costs_him_the_push(self):
        days = armand_learns.Story(90001).lived(Fixed("check", True))
        self.assertGreater(armand_learns.pays(days, 0, 0.0), armand_learns.pays(days, 0, 1.0))

    def test_the_blind_one_acts_the_same_every_week(self):
        weights = [0.5, 1, 3, -2, 0, 0, 0, -3, 1, 0, 0.1, 4, 0]
        blind = armand_learns.Armand(weights, sees_push=False)
        quiet, busy = ({"told": 1.0, "push": push, "hope": 0.5, "checked": 0.0} for push in (1.0, 5.0))
        self.assertEqual((blind.acts(quiet), blind.tells(quiet)), (blind.acts(busy), blind.tells(busy)))


if __name__ == "__main__":
    unittest.main()
