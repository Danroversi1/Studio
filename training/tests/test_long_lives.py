import json
import unittest

import numpy as np

from sims import long_lives as sim

N = {**sim.OURS, "others": 20}
IDS = list(range(110000, 110010))


class LongLives(unittest.TestCase):
    def test_the_same_seeds_give_the_same_lives(self):
        one, two = (sim.train({"ours": {"others": 20}}, IDS, None) for _ in range(2))
        self.assertEqual(json.dumps(one), json.dumps(two))

    def test_saved_is_what_was_lived(self):
        state = json.loads(json.dumps(sim.train({"ours": {"others": 20}}, IDS, None)))
        saved = np.array([[[float(x) for x in row.split()] for row in state["lives"][f"johnny-{i}"]] for i in IDS])
        life = sim.grow(IDS, "marie", N, "mild", sim.group_of(IDS))
        self.assertTrue((saved == life["memories"]).all())
        self.assertEqual(sim.goes_on(life, saved, IDS, "marie", N, "mild", sim.group_of(IDS)), 0.0)

    def test_what_he_foretells_never_uses_what_comes_later(self):
        group = sim.group_of(IDS)
        life, knows = sim.grow(IDS, "marie", N, "wide", group), sim.learned(group, "wide", N)
        other = {**life, "memories": life["memories"].copy()}
        other["memories"][:, 6:] = other["memories"][::-1, 6:]
        one, two = (sim.says(x, knows, N, "wide", [6, 12]) for x in (life, other))
        for way in one[6]:
            np.testing.assert_array_equal(one[6][way], two[6][way])
        self.assertGreater(abs(one[12]["personal"] - two[12]["personal"]).max(), 0)

    def test_consistency_is_what_it_says(self):
        rng = np.random.default_rng(1)
        for world, r in (("nothing", 0.0), ("alike", 0.7)):
            _, who = sim.people(rng, 20000, sim.OURS, world)
            self.assertAlmostEqual(np.corrcoef(who[:, 0, 2], who[:, 5, 2])[0, 1], r ** 2, delta=0.03)
            self.assertAlmostEqual(who[:, 3, 2].std(), 0.6, delta=0.02)

    def test_the_sum_over_stretches_agrees_with_brute_force(self):
        """With one circumstance only, his belief about the core can be done by hand."""
        knows = {"middle": np.zeros(6), "width": np.full(6, 0.36)}
        memory = np.zeros((1, 27))
        memory[0, 0], memory[0, 21] = 5.0, 2.0                 # firm 5, pointing to 0.4, on readiness alone
        r = 0.7
        mind = sim.takes_in(sim.begins(1, knows), memory, knows, np.append(np.full(len(sim.TRIES) - 1, r), r))
        core = np.linalg.solve(mind["a"][0, 0], mind["h"][0, 0])[0]
        noise = 1 / 5 + (1 - r ** 2) * 0.36
        self.assertAlmostEqual(core, 0.36 * r * 0.4 / (r ** 2 * 0.36 + noise), places=9)

    def test_nothing_reaches_when_nothing_was_seen(self):
        group = sim.group_of(IDS)
        first = sim.says(sim.grow(IDS, "marie", N, "mild", group), sim.learned(group, "mild", N), N, "mild", [0])[0]
        for way in ("half", "schedule", "personal", "swapped"):
            np.testing.assert_allclose(first[way], first["new"], atol=1e-9)

    def test_runs(self):
        state = sim.train({"ours": {"others": 20}}, IDS, None)
        out = sim.run({"ours": {"others": 20}, "state": state}, 0)
        self.assertTrue(all(np.isfinite(x) for x in out.values()))
        self.assertEqual(out["both_not_the_same"], 0.0)
        self.assertAlmostEqual(out["both_mild_beats_half"], out["both_mild_after_12_half"] - out["both_mild_after_12_personal"])


if __name__ == "__main__":
    unittest.main()
