import random
import unittest

from sims import she_has_changed as she

N = dict(she.OURS)


def luck(seed):
    draw = random.Random(seed)
    return {f"{what}{i}": draw.random() for i in range(she.OLD + she.LATELY)
            for what in ("service", "marie", "johnny", "evening", "watches")}


class SheHasChangedTest(unittest.TestCase):
    def test_same_sights_same_expectation(self):
        seen = [True, False, True, True]
        self.assertEqual(she.expects("fades", 0.9, seen, 0.5), she.expects("fades", 0.9, list(seen), 0.5))

    def test_by_hand(self):
        """Nothing forgotten: three failures of four, and 0.5 that stands for four times. (3 + 2) / 8."""
        self.assertAlmostEqual(she.expects("fades", 1.0, [True, False, True, True], 0.5), 0.625)
        self.assertAlmostEqual(she.goes(0.8, 0.625), 0.5)

    def test_what_johnny_sees_does_not_move_her(self):
        """The same couple, and only what he sees differs: she goes as often."""
        one, other = luck(4), luck(4)
        for i in range(she.OLD + she.LATELY):
            other[f"johnny{i}"] = 1 - other[f"johnny{i}"]
            other[f"watches{i}"] = 1 - other[f"watches{i}"]
        pasts = []
        for lucky in (one, other):
            _, hers, _ = she.history(lucky, she.fails("worse", None, N), N)
            pasts.append(she.her_past(lucky, hers, 0.8, "fades", 0.9, 0.65))
        self.assertEqual(*pasts)

    def test_up_to_the_change_nobody_can_tell(self):
        """What happens lately reaches nobody's view of the first forty requests."""
        lucky = luck(5)
        rows = []
        for trend, half in (("worse", None), ("steady", "good")):
            _, hers, his = she.history(lucky, she.fails(trend, half, N), N)
            did, _ = she.her_past(lucky, hers, 0.8, "fades", 0.9, 0.65)
            rows.append((hers[:she.OLD], his[:she.OLD], did[:she.OLD]))
        self.assertEqual(*rows)

    def test_only_his_view_of_her_differs(self):
        """She goes as often whatever he saw, and the better he forecasts her the less he is off."""
        out = she.run({}, 7)
        for trend in she.TRENDS:
            self.assertEqual(out[f"{trend}_off_told"], 0.0)
            for view in she.VIEWS:
                none = out[f"{trend}_missed_{view}"] + out[f"{trend}_both_{view}"]
                self.assertTrue(0 <= none <= 100)

    def test_same_seed_same_result(self):
        self.assertEqual(she.run({}, 5), she.run({}, 5))


if __name__ == "__main__":
    unittest.main()
