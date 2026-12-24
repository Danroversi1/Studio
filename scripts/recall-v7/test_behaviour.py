from copy import deepcopy
import json
import unittest

from behaviour import _example, audit, compare


class BehaviourTests(unittest.TestCase):
    def setUp(self):
        self.p = _example()
        self.alt = deepcopy(self.p)
        self.alt["receipts"][0]["text"] = "At noon, the north gate opened."

    def test_controls(self):
        result = audit()
        self.assertEqual(result, json.loads(json.dumps(result, allow_nan=False)))
        self.assertTrue(result["passes"])
        self.assertEqual((result["passed"], result["checks"]), (10, 10))
        self.assertEqual(result["controls"]["sameSource"]["decision"], "denial")
        self.assertEqual(result["controls"]["independentSource"]["decision"], "support")

    def test_swap_and_rewording_without_rank_leakage(self):
        self.alt["receipts"].reverse()
        self.alt["candidates"]["support"].reverse()
        self.alt["candidates"]["denial"][0]["score"] = .001
        before = deepcopy((self.p, self.alt))
        out = compare(self.p, "a", "b", self.alt)
        self.assertEqual(before, (self.p, self.alt))
        self.assertTrue(out["passes"] and out["trustFlip"] and out["wordingInvariant"])
        self.assertEqual(out["changed"], "a")
        self.assertEqual(out["original"], out["reworded"])
        self.assertAlmostEqual(out["original"]["originalTrust"]["posterior"], 4/7)
        self.assertAlmostEqual(out["original"]["swappedTrust"]["posterior"], 3/7)

    def test_reject_missing_citations(self):
        for a, b in [("a", "a"), ("a", "missing")]:
            with self.assertRaises(ValueError):
                compare(self.p, a, b, self.alt)
        self.alt["candidates"]["denial"] = []
        with self.assertRaises(ValueError):
            compare(self.p, "a", "b", self.alt)

    def test_reject_confounded_interventions(self):
        for bad in [dict(self.alt, branch="other"), self.p]:
            with self.assertRaises(ValueError):
                compare(self.p, "a", "b", bad)
        for i, change in [(0, {"sourceRef": "other"}), (1, {"text": "A second change."}),
                          (2, {"received": {"day": 3, "beat": 2}})]:
            bad = deepcopy(self.alt)
            bad["receipts"][i].update(change)
            with self.assertRaises(ValueError):
                compare(self.p, "a", "b", bad)
        for p in (self.p, self.alt):
            p["receipts"][1]["received"] = p["asOf"]
        with self.assertRaises(ValueError):
            compare(self.p, "a", "b", self.alt)


if __name__ == "__main__":
    unittest.main()
