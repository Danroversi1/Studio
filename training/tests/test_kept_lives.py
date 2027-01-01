import json
import unittest

import numpy as np

from sims import kept_lives as k

FEW = {**k.OURS, "earlier": 6, "later": 5}


class KeptLives(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.state = json.loads(json.dumps(k.train({}, list(range(110000, 110010)), None)))

    def test_what_he_has_never_met_is_new(self):
        met = set(np.concatenate(list(k.STRETCHES.values())))
        self.assertFalse(met & set(k.NEVER))
        self.assertEqual(len(met) + len(k.NEVER), 32)

    def test_a_saved_life_is_the_life_that_was_lived(self):
        ids = self.state["couples"]
        saved = k.unpack([self.state["lives"][f"johnny-{i}"] for i in ids])
        lived = k.grow(ids, k.OURS, "marie")
        a, b = k.says(saved, k.OURS), k.says(lived, k.OURS)
        for way in a:
            np.testing.assert_array_equal(a[way], b[way])

    def test_every_earlier_version_can_be_taken_up_again(self):
        ids, n = self.state["couples"], k.OURS["occasions"]
        life = k.unpack([self.state["lives"][f"johnny-{i}"] for i in ids])
        b, unsure = life["versions"][0]
        for s in (1, 2):
            b, unsure = k.tidy(*k.weigh(life["at"][:, s * n:(s + 1) * n], life["did"][:, s * n:(s + 1) * n], b, unsure))
        np.testing.assert_array_equal(b, life["versions"][2][0])

    def test_what_is_true_of_her_does_not_reach_him(self):
        life = k.grow([1, 2], FEW, "marie")
        before = k.says(life, FEW)
        life["is"], life["is_then"] = life["is"] + 5, life["is_then"] - 5
        after = k.says(life, FEW)
        for way in before:
            np.testing.assert_array_equal(before[way], after[way])

    def test_a_life_does_not_depend_on_who_lives_beside_it(self):
        both, alone = k.grow([1, 2], FEW, "johnny"), k.grow([2], FEW, "johnny")
        np.testing.assert_array_equal(both["did"][1], alone["did"][0])
        np.testing.assert_allclose(both["versions"][2][0][1], alone["versions"][2][0][0], atol=1e-9)

    def test_later_lives_are_added_to_the_saved_ones(self):
        more = k.train({"ours": {"earlier": 3, "later": 2}}, [110020], self.state)
        self.assertEqual(len(more["lives"]), len(self.state["lives"]) + 2)

    def test_a_chance_is_held_let_go_or_asked_about(self):
        n = {"asks": 0.15}
        out = k.chances(np.array([1.0, 0.0, 0.5]), np.array([1.0, 0.0, 0.5]), np.array([0.1, 0.9, 0.5]), n)
        np.testing.assert_allclose(out["costs"], [0.1, 0.0, 0.4])
        np.testing.assert_allclose(out["asked"], [0, 0, 1])


if __name__ == "__main__":
    unittest.main()
