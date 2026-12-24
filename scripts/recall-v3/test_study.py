"""No pretrained model inference in these tests."""
import unittest
from pathlib import Path
from unittest.mock import patch

import engine
from engine import hypothesis, mismatches, shortlist, time_slots
from study import E, C, N, audit_design, evaluate, joint, packetize, select
from risk import Point


class Checks(unittest.TestCase):
    def test_open_questions_cannot_inherit_an_answer(self):
        self.assertEqual(hypothesis("Did Ana phone Pat?"), "Ana did phone Pat.")
        for q in ["Who called Pat?", "Did the crew call?", "Did Ana not call?"]:
            with self.assertRaises(ValueError):
                hypothesis(q)

    def test_clocks_and_speakers_differ(self):
        m = dict(occurred=dict(day=1, beat=2), received=dict(day=3, beat=4),
                 reader="listener", speaker="speaker", source="emerged", sourceRef="abc")
        self.assertFalse(mismatches(dict(speaker="speaker", occurred=dict(day=1), received=dict(beat=4)), m))
        self.assertEqual(mismatches(dict(speaker="listener", occurred=dict(day=3),
                                        received=dict(beat=2), sourceRef="speaker"), m),
                         ["occurred.day","received.beat","sourceRef","speaker"])

    def test_unknown_fields_and_negation_never_veto(self):
        q = dict(actor="kai", action="take", **time_slots("Monday morning"))
        self.assertEqual(mismatches(q, dict(action="receive",negative=True)), [])
        self.assertEqual(mismatches(q, time_slots("Monday evening")), ["phase"])
        self.assertFalse(mismatches(q, time_slots("Monday and Tuesday")))
        self.assertFalse(mismatches(q, time_slots("before Monday")))

    def test_suppression_precedes_shortlist(self):
        rows = [dict(id=str(i), excluded=["weekday"] if i==0 else [], cosine=-i) for i in range(5)]
        self.assertEqual([r["id"] for r in shortlist(rows, True, 3)], ["1","2","3"])
        self.assertEqual(len(shortlist(rows, False, 5)), 5)

    def test_no_silent_success(self):
        p = Point(None,0,0,0,0)
        self.assertIsNone(select([p,Point(.5,1,1,0,0)],"all"))
        self.assertEqual(select([p,Point(.9,2,1,1,0),Point(.7,10,9,1,0)],"all"), .7)
        self.assertFalse(joint({E:{0:None},C:{0:None}}, {0:{"a":N}})["clearsGate"])

    def test_denials_and_conflicts_require_references(self):
        key = {0:{"a":E, "b":C}, 1:{"c":C, "d":N}}
        votes = {E:{0:"a",1:None}, C:{0:None,1:"d"}}
        r = joint(votes, key)
        self.assertEqual(r["missedConflicts"], [0])
        self.assertEqual(r["incorrect"], [0,1])
        votes[C] = {0:"b",1:"c"}
        self.assertTrue(joint(votes, key)["clearsGate"])

    def test_no_test_selection(self):
        ranks = {"q":[dict(id="m", excluded=[], cosine=.9, nli={E:.8,C:.1,N:.1})]}
        first = evaluate(ranks, {"q":{"m":E}}, None)
        thresholds = {arm:{s:v["cutoff"] for s,v in data.items() if s in (C,E)}
                      for arm,data in first["arms"].items()}
        with patch("study.select", side_effect=AssertionError("retuned")):
            check = evaluate(ranks, {"q":{"m":N}}, thresholds)
        self.assertEqual(check["arms"]["all"][E]["errors"],1)

    def test_public_separation_and_direction(self):
        audit_design()
        packets, _ = packetize("calibration")
        with patch("engine.slots", side_effect=lambda folder,texts: [{} for _ in texts]) as extract:
            pairs = []
            class Vec:
                def __matmul__(self, other):
                    return .1
            def verify(premise, claim):
                pairs.append((premise,claim))
                return {C:.1,E:.2,N:.7}
            engine.predict(packets[:1], Path("."), (lambda _:Vec(), verify))
            texts = [m["text"] for m in packets[0]["memories"]]
            self.assertEqual(extract.call_args_list[0].args[1], texts)
            self.assertEqual(len(pairs),10)
            self.assertEqual([x for x,_ in pairs],texts*2)
            self.assertEqual(pairs[0][1],hypothesis(packets[0]["queries"][0]["text"]))


if __name__ == "__main__":
    unittest.main()
