"""Leaving out ties hides nothing else."""

import json
import unittest

from trainloop import again, spec


class Ties(unittest.TestCase):
    def test_no_mark_uses_a_number_that_is_left_out(self):
        for name, ties in again.TIES.items():
            for gate in spec.load(name)["gates"]:
                self.assertFalse(gate["metric"].endswith(ties), gate["id"])

    def test_only_those_are_left_out(self):
        x = {"a_twins_one": 1.0, "b": [{"twins_one": 2, "twins": 3}]}
        self.assertEqual(again.without_ties("r138-partly-the-same", x), {"b": [{"twins": 3}]})
        self.assertEqual(again.without_ties("another", x), x)

    def test_a_verdict_that_changed_is_still_found(self):
        name = "r138-partly-the-same"
        saved = json.loads((spec.ROOT / "results" / f"{name}.json").read_text())
        old = again.without_ties(name, {k: saved[k] for k in ("score", "results")})
        new = json.loads(json.dumps(old))
        self.assertTrue(again.same_but_for_rounding(old, new))
        new["score"]["passed"] = not new["score"]["passed"]
        self.assertIsNone(again.same_but_for_rounding(old, new))


if __name__ == "__main__":
    unittest.main()
