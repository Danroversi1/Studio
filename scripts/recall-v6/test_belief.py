"""Synthetic arithmetic and isolation checks. No scoring of named characters."""
from copy import deepcopy
import json
import math
import unittest

from belief import update


def receipt(rid, source, origin, stance, day=1, reader="reader"):
    return dict(id=rid, sourceRef=source, lineage=origin, stance=stance,
                reader=reader, received={"day": day, "beat": 1})


class BeliefChecks(unittest.TestCase):
    def setUp(self):
        self.yes = receipt("a", "desk", "first", "support")
        self.no = receipt("b", "field", "second", "denial", day=2)
        self.pair = [self.yes, self.no]
        self.trust = {"desk": 0.8, "field": 0.75}

    def test_symmetric_likelihood_and_auditable_odds(self):
        result = update("reader", "claim", self.pair, self.trust)
        self.assertTrue(result["sawBoth"])
        self.assertEqual(result["decision"], "support")
        self.assertAlmostEqual(result["posterior"], 4/7)
        self.assertAlmostEqual(result["logOdds"], math.log(4/3))
        self.assertAlmostEqual(result["terms"]["sources"][1]["logLikelihoodRatio"], -math.log(3))
        self.assertEqual(result, json.loads(json.dumps(result, allow_nan=False)))
        only_denial = update("reader", "claim", [self.no], self.trust)
        self.assertFalse(only_denial["sawBoth"])
        self.assertAlmostEqual(only_denial["posterior"], 0.25)

    def test_identical_records_different_readers(self):
        other = [dict(r, reader="other") for r in self.pair]
        result = update("other", "claim", other, {"desk": 0.75, "field": 0.8})
        self.assertAlmostEqual(result["posterior"], 3/7)
        self.assertEqual(result["decision"], "denial")
        for item in (other[0], dict(self.yes, claim="something else")):
            with self.assertRaises(ValueError):
                update("reader", "claim", [item], self.trust)

    def test_prior_and_signed_shifts_only_change_belief(self):
        for args in (dict(prior=0.3), dict(commitment=-0.5), dict(intuition=-0.5)):
            result = update("reader", "claim", self.pair, self.trust, **args)
            self.assertEqual(result["decision"], "denial")
            self.assertTrue(result["sawBoth"])
            self.assertEqual(result["citations"], self.pair)
        tie = update("reader", "claim", self.pair, {"desk": 0.8, "field": 0.8})
        self.assertEqual((tie["decision"], tie["reason"], tie["posterior"]),
                         ("defer", "balanced_odds", 0.5))

    def test_no_rank_or_unrelated_trust_leak_and_no_input_mutation(self):
        self.yes.update(rank=1, confidence=0.99, occurred={"day":0,"beat":0})
        before = deepcopy((self.pair, self.trust))
        result = update("reader", "claim", self.pair, self.trust)
        self.assertEqual((self.pair, self.trust), before)
        altered = [dict(r, rank=5, confidence=0.01) for r in self.pair]
        self.assertEqual(update("reader", "claim", altered, dict(self.trust, unseen=0.1)), result)
        result["citations"][0]["received"]["day"] = 99
        result["citations"][0]["occurred"]["beat"] = 1
        self.assertEqual((self.pair,self.trust), before)

    def test_sources_and_copies_count_once_even_with_a_bridge(self):
        # The first and second statements appear independent until the bridge links them.
        r2 = receipt("r2", "copy", "second", "support", 2)
        bridge = receipt("r3", "copy", "first", "support", 3)
        trust = {"desk":0.8,"copy":0.9}
        single = update("reader", "claim", [self.yes], trust)
        independent = update("reader", "claim", [self.yes, r2], trust)
        self.assertAlmostEqual(independent["posterior"], 36/37)
        for extra in ([bridge], [dict(r2, sourceRef="desk")], [r2,bridge], [bridge,r2]):
            rows = [self.yes]+extra
            result = update("reader", "claim", rows, trust)
            self.assertEqual(result["posterior"], single["posterior"])
            self.assertEqual(len(result["terms"]["sources"]),1)
            self.assertEqual(len(result["citations"]),len(rows))
            self.assertEqual(update("reader","claim",rows[::-1],trust),result)

    def test_dependent_conflict_and_simultaneous_copies_defer(self):
        opposite = dict(self.no, lineage="first")
        result = update("reader","claim",[self.yes,opposite],self.trust)
        self.assertTrue(result["sawBoth"])
        self.assertEqual(result["reason"],"conflicting_dependent_accounts")
        same_time = dict(self.yes, id="copy", sourceRef="field")
        self.assertEqual(update("reader","claim",[same_time,self.yes],self.trust)["reason"],
                         "ambiguous_source_trust")

    def test_missing_data_is_not_evidence(self):
        no_origin = dict(self.no)
        del no_origin["lineage"]
        for rows, trust, reason in [
            ([],self.trust,"no_evidence"), (self.pair,None,"missing_trust"),
            (self.pair,{"desk":0.6},"missing_trust"), (self.pair,{"field":None},"missing_trust"),
            ([self.yes,no_origin],self.trust,"unknown_lineage"),
            ([self.yes,dict(self.no,lineage="unknown")],self.trust,"unknown_lineage"),
            ([dict(self.yes,sourceRef="unknown")],self.trust,"unknown_source"),
        ]:
            result = update("reader","claim",rows,trust,prior=.99,commitment=1,intuition=1)
            self.assertEqual((result["decision"],result["reason"]),("defer",reason))
            self.assertIsNone(result["posterior"])
            self.assertEqual(len(result["citations"]),len(rows))

    def test_strict_receipts_and_probability_bounds(self):
        for row in (dict(self.no,id="a"), dict(self.no,stance="guess"),
                    dict(self.no,received={"day":-1,"beat":1}),
                    dict(self.no,occurred={"day":2,"beat":2})):
            with self.assertRaises(ValueError):
                update("reader","claim",[self.yes,row],self.trust)
        for v in (True, None, -0.1, 0, 1, float("nan"), float("inf")):
            with self.assertRaises(ValueError):
                update("reader","claim",self.pair,self.trust,prior=v)
            if v is not None:
                with self.assertRaises(ValueError):
                    update("reader","claim",self.pair,{"desk":v})
        for v in (True, 1.01, -1.01, float("nan")):
            with self.assertRaises(ValueError):
                update("reader","claim",self.pair,self.trust,intuition=v)


if __name__ == "__main__":
    unittest.main()
