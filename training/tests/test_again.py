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


class AnotherCourse(unittest.TestCase):
    def result(self, strays=0, by=5.0, passed=True, verdict="holds"):
        lives = {str(i): {"gain": float(i % 7), "asked": float(i % 5)} for i in range(100)}
        for i in range(strays):
            lives[str(i)] = {"gain": lives[str(i)]["gain"] + by, "asked": 4.0 - lives[str(i)]["asked"]}
        return {"score": {"gates": [{"id": "g", "passed": passed}]}, "results": {"main": lives},
                "sensitivity": [{"points": [{"verdict": verdict}]}], "checkpoint_sha256": "x"}

    def test_a_stray_history_is_told_and_allowed(self):
        self.assertIn("2 of 100", again.another_course(self.result(), self.result(2)))

    def test_anything_more_is_a_different_result(self):
        for other in (self.result(4), self.result(2, by=50.0), self.result(2, passed=False), self.result(2, verdict="unclear")):
            self.assertIsNone(again.another_course(self.result(), other))


if __name__ == "__main__":
    unittest.main()
