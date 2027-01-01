import random
import unittest

from sims import launch_weeks, the_middle


def mean(metric, seeds=range(90000, 90015), **params):
    return sum(launch_weeks.run(params, seed)[metric] for seed in seeds) / len(seeds)


class LaunchWeeksTest(unittest.TestCase):
    def test_a_push_that_never_changes_is_round_49(self):
        for seed in range(90000, 90010):
            rng = random.Random(seed)
            n = {**the_middle.NUMBERS, "cares": 4 * rng.random()}
            days = launch_weeks.PAST + launch_weeks.WAIT
            rows = [(rng.random(), rng.random(), rng.random(),
                     {c: the_middle.gumbel(rng) for c in the_middle.CHOICES}, the_middle.gumbel(rng),
                     [({a: the_middle.gumbel(rng) for a in the_middle.ACTS}, the_middle.gumbel(rng),
                       the_middle.gumbel(rng)) for _ in the_middle.LINKS]) for _ in range(days)]
            old = the_middle.play(rows, dict(n), asks=True)
            new = launch_weeks.play(rows, dict(n), [n["push"]] * days, ["quiet"] * days)
            self.assertEqual(old["harm"], launch_weeks.share(new, "harm", "findings"))
            self.assertEqual(old["used"], launch_weeks.share(new, "used", "findings"))
            self.assertEqual(old["took_out"], launch_weeks.share(new, "took_out", "shaky"))

    def test_one_week_in_four_and_the_week_after_is_marked(self):
        kinds = launch_weeks.calendar(random.Random(1), 280, 4)
        self.assertEqual(kinds.count("launch"), 70)
        for day in range(7, 280, 7):
            if kinds[day] == "after":
                self.assertEqual(kinds[day - 1], "launch")

    def test_with_no_difference_between_weeks_the_order_changes_nothing(self):
        same = {"dial": ["launch", 1.0]}
        self.assertEqual(mean("harm", arm="weeks", **same), mean("harm", arm="days", **same))

    def test_another_calendar_changes_the_counting_and_not_the_story(self):
        self.assertAlmostEqual(mean("harm", arm="weeks"), mean("harm", arm="weeks", named="another"))

    def test_an_armand_who_tells_loses_nothing(self):
        self.assertEqual(mean("lost_armand", arm="weeks", saves="tells"), 0)


if __name__ == "__main__":
    unittest.main()
