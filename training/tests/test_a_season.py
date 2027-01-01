"""The season: nobody knows too early, one act more moves nobody's luck, and the ways differ only in judgment."""

import copy
import json
import tempfile
import unittest

import numpy as np

from sims import a_season as z
from sims import long_lives as before
from trainloop.lives import Lives
from trainloop.spec import ROOT

N = {**z.OURS, "days": 30, "stretches": 3}
ALL = ["learning"] * 3


class Season(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.w = z.worlds(range(114000, 114040), N)
        cls.start = z.brought(cls.w, N, 1)
        cls.plain = z.season(cls.w, N, cls.start, ALL, trace=True)
        cls.found = z.season(cls.w, N, cls.start, ALL, found=True, trace=True)

    def test_the_same_twice(self):
        again = z.season(self.w, N, self.start, ALL)
        for key, value in self.plain[0].items():
            np.testing.assert_array_equal(value, again[0][key])

    def test_nobody_knows_too_early(self):
        for whom in (1, 2):
            self.assertEqual(z.too_early(self.plain[3], self.found[3], whom).sum(), 0)
        self.assertTrue((self.plain[1][:, 1:] != self.found[1][:, 1:]).any(), "it never reaches anybody, so the test says nothing")

    def test_a_leak_is_caught(self):
        leaky = copy.deepcopy(self.found[3])
        leaky = [[a + 1e-9 * (j == 0), b, c] for j, (a, b, c) in enumerate(leaky)]
        self.assertGreater(z.too_early(self.plain[3], leaky, 1).sum(), 0)

    def test_the_frozen_one_keeps_what_he_brought(self):
        held = z.season(self.w, N, self.start, ["frozen", "learning", "learning"])[2]
        np.testing.assert_array_equal(held[0][:, 0], self.start[0][:, 0])
        self.assertTrue((held[0][:, 1] != self.start[0][:, 1]).any())

    def test_watching_acts_as_frozen(self):
        frozen = z.season(self.w, N, self.start, ["frozen", "learning", "learning"])
        watching = z.season(self.w, N, self.start, ["watching", "learning", "learning"])
        np.testing.assert_array_equal(frozen[1], watching[1])
        self.assertTrue((watching[2][0][:, 0] != frozen[2][0][:, 0]).any())

    def test_every_thing_ends_once(self):
        t, ended = self.plain[:2]
        np.testing.assert_array_equal(t["begun"], t["done"] + t["late"] + t["dropped"])
        for how, key in ((1, "done"), (2, "late"), (3, "dropped")):
            np.testing.assert_array_equal((ended == how).sum((2, 3)), t[key])

    def test_a_yes_costs_the_other_an_hour(self):
        t = self.plain[0]
        np.testing.assert_array_equal(t["gave"].sum(1), (t["asked"] - t["refused"] - t["busy"]).sum(1))

    # Three faults, planted. The audit works everybody's ideas out again from what they were told, and has to find each of them.

    def answers(self, i):
        """The first answer that this one gets, in the first life where there is one: life, day, whom, circumstance, yes."""
        for day, (_, seen, _) in enumerate(self.plain[3]):
            for row in np.nonzero((seen[:, i, 3] == 1) | (seen[:, i, 3] == 2))[0]:
                if day > 1:
                    return row, day, int((z.OTHERS[i] == seen[row, i, 4] - 1).argmax()), seen[row, i, 5] - 1, float(seen[row, i, 3] == 1)

    def found_out(self, meddle):
        days = z.season(self.w, N, self.start, ALL, trace=True, meddle=meddle)[3]
        return z.unwitnessed(days, self.start, ALL).sum()

    def test_nothing_is_found_where_there_is_no_fault(self):
        self.assertEqual(self.found_out(None), 0)
        self.assertEqual(z.hours_twice(self.w, self.plain[3]).sum(), 0)

    def tells(self, i, j, row, day, c, yes):
        def meddle(today, b, s):
            if today == day:
                b[[row], i, j], s[[row], i, j] = z.takes(b[[row], i, j], s[[row], i, j], z.X[[c]], np.array([yes]))
        return meddle

    def test_johnny_gets_an_answer_that_was_meant_for_marie(self):
        row, day, _, c, yes = self.answers(1)
        self.assertEqual(self.found_out(self.tells(0, 1, row, day, c, yes)), 1)

    def test_ilya_learns_an_answer_before_he_has_asked(self):
        row, day, j, c, yes = self.answers(2)
        self.assertEqual(self.found_out(self.tells(2, j, row, day - 1, c, yes)), 1)

    def test_an_answer_is_taken_for_one_to_another_question(self):
        row, day, j, c, yes = self.answers(0)
        held = self.plain[3][day - 1][2]

        def meddle(today, b, s):
            if today == day:
                b[[row], 0, j], s[[row], 0, j] = z.takes(held[2][[row], 0, j], held[3][[row], 0, j], z.X[[(c + 5) % 32]], np.array([yes]))
        self.assertEqual(self.found_out(meddle), 1)

    def test_one_hour_goes_to_one_of_two_who_ask_at_once(self):
        both = 0
        for day, (_, seen, _) in enumerate(self.plain[3]):
            asked = np.stack([(seen[:, :, 4] == j + 1).sum(1) for j in range(3)], axis=1)
            gave = np.stack([((seen[:, :, 4] == j + 1) & (seen[:, :, 3] == 1)).sum(1) for j in range(3)], axis=1)
            clash = (asked == 2) & (self.w["free"][:, :, day] == 1)
            self.assertTrue((gave[clash] <= 1).all())
            both += clash.sum()
        self.assertGreater(both, 0)

    def test_there_is_one_marie(self):
        np.testing.assert_array_equal(self.w["bears"][:, 0, 0], self.w["bears"][:, 2, 1])     # to Johnny and to Ilya

    # What is kept.

    def test_an_interrupted_season_goes_on_the_same(self):
        for day in (1, 11, 29):
            again = z.season(self.w, N, self.start, ALL, since=z.season(self.w, N, self.start, ALL, until=day))
            for key, value in self.plain[0].items():
                np.testing.assert_array_equal(value, again[0][key])
            np.testing.assert_array_equal(self.plain[1], again[1])
            np.testing.assert_array_equal(self.plain[2][1], again[2][1])

    def test_through_the_store_for_lives(self):
        text = z.season(self.w, N, self.start, ALL, until=11)
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            Lives(a, b).save("main", 11, {"three": {"all": text}}, kind="start")
            back = Lives(a, b).read("main")[0]["three"]["all"]
        np.testing.assert_array_equal(self.plain[1], z.season(self.w, N, self.start, ALL, since=back)[1])

    def test_the_saved_lives_of_round_139_can_be_lived_on(self):
        """The very lives that passed there open a season, and expect nearly what they foretold there."""
        saved = json.loads((ROOT / "checkpoints" / "r139-longer-lives.json").read_text())
        state = saved.get("state", saved)
        n, ids = state["made"], state["couples"][:before.BLOCK]
        knows = before.learned(before.group_of(ids), n["world"], n)
        memories = np.array([[[float(x) for x in row.split()] for row in state["lives"][f"johnny-{i}"]] for i in ids])
        mind = before.begins(len(ids), knows)
        for j in range(memories.shape[1]):
            mind = before.takes_in(mind, memories[:, j], knows)
        there = np.einsum("nr,nrc->nc", before.weighted(np.tile(knows["consistent"], (len(ids), 1)), before.fits(mind, knows)), before.chances(mind, knows))
        b, s = z.opens(memories, knows)
        here = z.willing(b[:, None], s[:, None], np.tile(z.X, (len(ids), 1, 1)))[0]
        self.assertLess(abs(here - there).max(), 0.02)


if __name__ == "__main__":
    unittest.main()
