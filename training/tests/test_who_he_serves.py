import unittest

from sims import mood_lab
from sims.launch_weeks import WEEK
from sims.responsibility import PAST
from sims.the_moment import FEEL
from sims.who_he_serves import CHANNELS, Lab, World, live, run, society
from trainloop.score import score_gate


class WhoHeServesTest(unittest.TestCase):
    def test_with_a_neutral_contact_it_is_round_71s_lab(self):
        world = World(90000)
        ours, before = Lab(world.n), mood_lab.Lab(world.n)
        for day, row in enumerate(world.rows):
            moods = {"armand": world.attitude[day // WEEK], "public": 0.2}
            a, b = ours.finding(row, 3.33, moods), before.finding(row, 3.33, moods, FEEL)
            for part in ("used", "harm", "checked", "told"):
                self.assertEqual(a[part], b[part])

    def test_only_what_he_is_told_reaches_him(self):
        for seed in (90000, 90001):
            got = run({"arm": "worlds"}, seed)
            for part in ("leaks", "hidden_changes", "deaf_changes", "twice"):
                self.assertEqual(got[part], 0)

    def test_if_society_does_not_care_neither_does_he(self):
        got = run({"s": 0.0, "light": True}, 90000)
        self.assertEqual([got["changed"], got["cost_loss"]], [0, 0])

    def test_a_neutral_society_adds_nothing(self):
        world = World(90000)
        days, _ = live(world, True, lambda week: 0.5, {})
        self.assertEqual(society(world, days, {}, 0.5), [])
        self.assertEqual(days[0][0], PAST)

    def test_a_channel_can_be_taken_out(self):
        world = World(90000)
        days, _ = live(world, True, lambda week: 0.4, {})
        named = {name for _, name, _ in society(world, days * 1, {"s": 2.0}, 0.1)}
        for cut in CHANNELS:
            left = {name for _, name, _ in society(world, days, {"s": 2.0, "cut": cut}, 0.1)}
            self.assertEqual(left, named - {cut})

    def test_the_two_other_ways_to_pass(self):
        rows = {str(i): {"x": 1.0 + (i % 2) * 8, "shuffled_0": 0.5, "shuffled_1": -0.5} for i in range(40)}
        gate = {"id": "g", "metric": "x", "arm": "a", "op": ">=", "threshold": 4.9, "min_seed_share": 0.0}
        self.assertFalse(score_gate(gate, {"a": rows})["passed"])
        self.assertTrue(score_gate({**gate, "test": "mean"}, {"a": rows})["passed"])
        self.assertTrue(score_gate({**gate, "test": "shuffles"}, {"a": rows})["passed"])
        small = {seed: {**row, "x": 0.01} for seed, row in rows.items()}
        self.assertFalse(score_gate({**gate, "test": "shuffles"}, {"a": small})["passed"])


if __name__ == "__main__":
    unittest.main()
