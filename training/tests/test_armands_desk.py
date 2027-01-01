import random
import unittest

from sims import armands_desk, launch_weeks


def mean(metric, seeds=range(90000, 90015), **params):
    return sum(armands_desk.run(params, seed)[metric] for seed in seeds) / len(seeds)


class ArmandsDeskTest(unittest.TestCase):
    def test_the_usual_armand_is_round_65(self):
        for seed in range(90000, 90010):
            rows, kinds = self.chain(random.Random(seed))
            felt = [5.0 if kind == "launch" else 1.0 for kind in kinds]
            old = launch_weeks.play(rows, {**armands_desk.NUMBERS, **armands_desk.CALENDAR}, felt, kinds)
            new = armands_desk.play(rows, {**armands_desk.NUMBERS, **armands_desk.CALENDAR}, felt, kinds)
            for kind in kinds:
                for what, count in old[kind].items():
                    self.assertEqual(count, new[kind][what])

    def chain(self, rng):
        g = armands_desk.gumbel
        days = armands_desk.PAST + armands_desk.WAIT
        rows = [(rng.random(), rng.random(), rng.random(), {c: g(rng) for c in armands_desk.CHOICES}, g(rng),
                 [({a: g(rng) for a in armands_desk.ACTS}, g(rng), g(rng)) for _ in armands_desk.LINKS])
                for _ in range(days)]
        return rows, armands_desk.calendar(rng, days, 4)

    def test_an_armand_who_always_tells_keeps_nothing(self):
        self.assertEqual(mean("kept", arm="always"), 0)

    def test_answering_for_nothing_is_the_usual_armand(self):
        self.assertEqual(mean("harm", arm="answers", dial=["answers", 0.0]), mean("harm", arm="usual"))

    def test_a_cool_head_changes_nothing_when_no_week_is_different(self):
        same = {"dial": ["launch", 1.0]}
        self.assertEqual(mean("harm", arm="cool", **same), mean("harm", arm="usual", **same))


if __name__ == "__main__":
    unittest.main()
