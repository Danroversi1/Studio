import unittest
from unittest.mock import patch
import numpy as np
from inputs import (packet, mismatch, dump, validate_inputs, collect, ROOT)
from decision import (adjusted, softmax, decide, boundary, calibrate, COST, DRAWS)
from experiment import evaluate, score


class Checks(unittest.TestCase):
    def test_no_denial_from_different_time(self):
        scale,_ = mismatch("Aya did play at dawn.", {"phase":"am"}, "Aya played at dusk.", {"phase":"eve"})
        self.assertEqual(scale,0)
        z = np.array([3.,0.,1.])
        p = adjusted(z,scale,2)
        self.assertAlmostEqual(p.sum(),1.)
        self.assertEqual(p[0],0)
        self.assertEqual(p[1],softmax(z/2)[1])

    def test_qualifiers_and_uncertainty(self):
        def rate(q, r, text):
            return mismatch("Lila did buy a hat.",q,text,r)[0]
        self.assertEqual(rate({"object":"blue hat"},{"object":"red hat"},"Lila bought a red hat."),0)
        self.assertEqual(rate({},{},"Lila might have bought a hat."),.5)
        self.assertEqual(rate({},{},"Lila bought a hat."),1)
        self.assertEqual(rate({"actor":"lila"},{"actor":"saturday lila"},"On Saturday Lila bought a hat."),1)

    def test_one_receipt_cannot_create_a_dispute(self):
        action,_,_ = decide([.99,.99],{"support":"one","denial":"one"})
        self.assertNotEqual(action,3)
        self.assertEqual(decide([.99,.99],{"support":"m1","denial":"m2"})[0],3)
        self.assertEqual(decide([0,0],{})[0],0)
        self.assertGreater(COST[3,1],COST[3,0])

    def test_conditional_thresholds(self):
        refs = {"support":"a","denial":"b"}
        for p,action in [(0.83,0),(.84,1)]:
            self.assertEqual(decide([p,0],refs)[0],action)
        for p,action in [(.11,1),(.12,0),(.33,0),(.34,3)]:
            self.assertEqual(decide([1,p],refs)[0],action)
        self.assertIsNone(boundary([0,0],5/6))
        self.assertAlmostEqual(boundary([0,4],5/6),5/6)

    def test_suppression_cost_and_references(self):
        reports,_ = score({"q":{"state":"supported","evidence":{"support":"a"}}},
                          {"q":{"a":"E","b":"C"}})
        self.assertEqual(reports["totalCost"],10)
        self.assertEqual(reports["missedDisputes"],["q"])
        bad,_ = score({"q":{"state":"disputed","evidence":{"support":"a","denial":"z"}}},
                      {"q":{"a":"E","b":"C","z":"N"}})
        self.assertEqual(bad["errors"],["q"])
        self.assertEqual(bad["missedDisputes"],["q"])

    def test_complete_synthetic_fit_and_no_test_refit(self):
        validate_inputs()
        rng = np.random.default_rng(211)
        batch,labels = packet("calibration")
        # Dummy logits independent of labels. Real visibility boundary, fake text parser.
        with patch("inputs.engine.slots",side_effect=lambda f,t:[{} for _ in t]):
            raw = collect(batch,ROOT,lambda m,c:rng.normal(size=3).tolist())
        self.assertEqual(sum(len(r) for r in raw.values()),240)
        params,ci = calibrate(raw,labels)
        self.assertEqual(ci["draws"],DRAWS)
        with patch("decision.fit",side_effect=AssertionError("refit during evaluation")):
            first = evaluate(raw,labels,params)
            for row in labels.values():
                for key in row:
                    row[key] = "N"
            second = evaluate(raw,labels,params)
        self.assertEqual(first["traces"],second["traces"])
        self.assertTrue(dump(first))

    def test_inputs_remain_public_only(self):
        for value in ("held-out","private","../challenge"):
            with self.assertRaises(ValueError):
                packet(value)


if __name__ == "__main__":
    unittest.main()
