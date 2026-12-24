"""Synthetic observer inputs only. No model or stored rehearsal is involved."""
import json
import unittest
from copy import deepcopy

from choice import choose, make_event


class ChoiceTests(unittest.TestCase):
    def setUp(self):
        self.refs = {"support": "r1", "denial": "r2"}
        self.event = make_event("first", "q", "disputed", self.refs)
        self.equal = {"r1": 0.7, "r2": 0.7}

    def test_dispute_survives_different_readers_and_choices(self):
        events = [make_event(reader, "q", "disputed", self.refs)
                  for reader in ("first", "second", "third")]
        inputs = [self.equal, {"r1": 0.8, "r2": 0.3}, {"r1": 0.3, "r2": 0.8}]
        audits = [choose(event, trust) for event, trust in zip(events, inputs)]
        self.assertEqual([a["side"] for a in audits], ["defer", "support", "denial"])
        for event, audit in zip(events, audits):
            self.assertTrue(audit["disputedSeen"])
            self.assertNotIn("side", event)
            self.assertEqual(audit["evidence"], self.refs)
            self.assertEqual(audit["observer"], event["observer"])
            self.assertEqual(audit, json.loads(json.dumps(audit, allow_nan=False)))

    def test_same_event_different_inputs(self):
        trust = {"r1": 0.65, "r2": 0.70}
        before = deepcopy((self.event, trust))
        neutral = choose(self.event, trust)
        self.assertEqual(neutral["side"], "denial")
        committed = choose(self.event, trust, commitment=1)
        self.assertEqual(committed["side"], "support")
        self.assertEqual(committed["margin"], 0.05)
        self.assertEqual(committed["contributions"]["commitment"], 0.10)
        self.assertEqual(choose(self.event, trust, intuition=1)["side"], "support")
        self.assertEqual(choose(self.event, trust, intuition=0.5)["reason"], "tie")
        self.assertEqual((self.event, trust), before)
        self.refs.clear()
        committed["evidence"].clear()
        self.assertEqual(self.event, before[0])

    def test_scores_cannot_substitute_for_trust(self):
        event = make_event("first", "q", "disputed", self.refs, scores={"r1": 1, "r2": 0})
        self.assertEqual(event, self.event)
        for trust in (None, {}, {"r1": 1}, {"r2": 0}):
            result = choose(event, trust, commitment=1, intuition=1)
            self.assertEqual((result["side"], result["reason"]), ("defer", "missing_trust"))
            self.assertTrue(result["disputedSeen"])
        self.assertEqual(choose(event, self.equal)["reason"], "tie")

    def test_dispute_policy_cannot_fabricate_evidence(self):
        for state, refs in [("unknown", {}), ("supported", {"support": "r1"}), ("denied", {"denial": "r2"})]:
            result = choose(make_event("first", "q", state, refs), self.equal, commitment=1, intuition=1)
            self.assertEqual((result["side"], result["reason"]), ("defer", "not_disputed"))
            self.assertEqual(result["evidence"], refs)
            self.assertFalse(result["disputedSeen"])

    def test_reject_bad_inputs(self):
        for refs in ({}, {"support": "r1"}, dict(self.refs, denial="r1"), dict(self.refs, denial="")):
            with self.assertRaises(ValueError):
                make_event("first", "q", "disputed", refs)
        with self.assertRaises(ValueError):
            choose(dict(self.event, disputedSeen=False), self.equal)
        for value in (True, float("nan"), float("inf"), -1.1, 1.1):
            with self.assertRaises(ValueError):
                choose(self.event, self.equal, commitment=value)
            with self.assertRaises(ValueError):
                choose(self.event, self.equal, intuition=value)
            with self.assertRaises(ValueError):
                choose(self.event, dict(self.equal, r1=value))
        with self.assertRaises(ValueError):
            choose(self.event, dict(self.equal, r1=-0.01))


if __name__ == "__main__":
    unittest.main()
