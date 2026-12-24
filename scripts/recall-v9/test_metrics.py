"""Isolated, hand-countable checks. No study inputs or models."""
from copy import deepcopy
import json
import unittest

from metrics import SLOTS, score


def claim(i):
    return dict(actor="a", action="inspect", object="watch",
                interval=[2, 850, 3, 0], polarity="positive", source="report/"+i)


class Metrics(unittest.TestCase):
    def test_wrong_object_and_source_abstentions_and_false_accept(self):
        gold = {i:claim(i) for i in "abcd"}
        gold.update(e={"unresolved":"unknown"}, f={"unresolved":"uncertain"})
        pred = dict(a=claim("a"), b=dict(claim("b"), object="ring"),
                    c=dict(claim("c"), source="report/a"), d={"unresolved":"invalid"},
                    e=claim("e"), f={"unresolved":"invalid"})
        before = deepcopy([gold, pred])
        out = score(gold, pred)
        self.assertEqual(before, [gold, pred])
        self.assertEqual(out["exact"], dict(tp=1, fp=3, fn=3, precision=.25, recall=.25, f1=.25))
        self.assertEqual(out["slots"]["actor"]["tp"], 3)
        self.assertEqual(out["slots"]["object"]["tp"], 2)
        self.assertEqual(out["slots"]["source"]["tp"], 2)
        self.assertEqual(out["micro"]["tp"], 16)
        self.assertEqual(out["micro"]["fp"], 8)
        self.assertEqual(out["micro"]["fn"], 8)
        self.assertAlmostEqual(out["macro"]["f1"], 2/3)
        self.assertEqual(out["coverage"], 4/6)
        self.assertEqual(out["answerableCoverage"], .75)
        self.assertEqual(out["falseAcceptRate"], .5)
        self.assertEqual(out["withheldAnswerable"], 1)
        reason = out["unresolved"]["byReason"]["invalid"]
        self.assertEqual((reason["n"], reason["answerable"]), (2, 1))
        self.assertEqual((reason["rate"], reason["shareOfWithheld"]), (2/6, 1))
        self.assertEqual(out["unresolved"]["goldByReason"]["unknown"]["falseAcceptRate"], 1)
        self.assertEqual(out["unresolved"]["goldByReason"]["uncertain"]["falseAcceptRate"], 0)

    def test_one_wrong_field_invalidates_whole_tuple(self):
        gold = {"a":claim("a")}
        mutations = dict(actor="b", action="occupy", object="watch-case", interval=[2,850,2,851],
                         polarity="negative", source="report/A")
        for k in SLOTS:
            with self.subTest(k=k):
                r = score(gold, {"a":dict(claim("a"), **{k:mutations[k]})})
                self.assertEqual(r["exact"],dict(tp=0, fp=1, fn=1, precision=0, recall=0, f1=0))
                self.assertEqual(r["micro"]["tp"],5)
                self.assertEqual(r["slots"][k]["f1"],0)
                self.assertEqual(r["coverage"],1)

    def test_complete_silence_and_undefined_denominators(self):
        gold = {"a":claim("a"), "b":claim("b")}
        silence = {"a":{"unresolved":"clock"}, "b":{"unresolved":"unknown"}}
        r = score(gold,silence)
        self.assertEqual(r["exact"],dict(tp=0,fp=0,fn=2,precision=None,recall=0,f1=0))
        self.assertEqual(r["unresolved"]["rate"],1)
        self.assertEqual(r["unresolved"]["byReason"]["clock"]["shareOfWithheld"],.5)
        self.assertIsNone(r["falseAcceptRate"])
        self.assertIsNone(r["macro"]["precision"])
        r = score(silence,silence)
        self.assertEqual(r["exact"]["tp"],0)
        self.assertIsNone(r["micro"]["f1"])
        self.assertIsNone(r["answerableCoverage"])
        self.assertEqual(json.loads(json.dumps(r, allow_nan=False)),r)
        r = score(silence,gold)
        self.assertEqual(r["micro"]["fp"],12)
        self.assertEqual(r["falseAcceptRate"],1)
        self.assertIsNone(r["exact"]["recall"])

    def test_wrong_keys_types_and_intervals(self):
        valid = {"a":claim("a")}
        bad = [None, [], {}, {"b":claim("a")}, {1:claim("a")},
               {"a":{"unresolved":" "}}, {"a":{"actor":"a"}}, {"a":None}]
        for v in [None, [0,0,0], (1,2,2,3), [0,1,0,1], [1,-1,2,3],
                  [True,1,2,3], [0,1.,1,2], [5,100,4,200]]:
            bad.append({"a":dict(claim("a"),interval=v)})
        for fields in (dict(source=""), dict(actor=" a"), dict(polarity=True),
                       dict(polarity="maybe"),dict(object=1),dict(unresolved="clock"),
                       dict(extra="ignored")):
            bad.append({"a":dict(claim("a"),**fields)})
        for candidate in bad:
            with self.subTest(candidate=candidate):
                with self.assertRaises(ValueError):
                    score(valid,candidate)
                with self.assertRaises(ValueError):
                    score(candidate,valid)

    def test_order_and_source_binding(self):
        gold = {"a":claim("a"),"b":claim("b")}
        pred = {"b":claim("b"),"a":claim("a")}
        self.assertEqual(score(gold,pred)["exact"]["f1"],1)
        self.assertEqual(score(gold,{"a":claim("b"),"b":claim("a")})["exact"]["f1"],0)


if __name__=="__main__":
    unittest.main()
