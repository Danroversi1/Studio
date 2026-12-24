"""Synthetic logits only. No inference or independent materials in protocol tests."""
import unittest
from unittest.mock import patch
import numpy as np

import pilot
import joint
from pairs import compare, packet, deliver, validate
from decision import softmax


def fixture(offset=0):
    return [dict(id=str(i),text=f"Receipt {i}",scale=1.,oldExcluded=False,
                 z=([0.,5.,0.] if i==offset else [4.,0.,0.] if i==1 else [0.,0.,10.]))
            for i in range(5)]


class Checks(unittest.TestCase):
    def test_disjoint_and_scoped(self):
        validate()
        for s in ("blind","../test","v4","private"):
            with self.assertRaises(ValueError):
                packet(s)

    def test_two_directions_and_coreference(self):
        calls = []
        def infer(a,b):
            calls.append([a,b])
            return [5,0,0] if a=="Receipt 0" else [0,1,1]
        r = fixture()
        r[0]["weekday"],r[1]["weekday"] = "monday","sunday"
        result = compare(r,infer)
        self.assertEqual(calls,[["Receipt 0","Receipt 1"],["Receipt 1","Receipt 0"]])
        self.assertGreater(result["forward"],result["reverse"])
        self.assertEqual(result["scale"],0.)
        self.assertLess(joint.vector(result,"paired")[2],joint.vector(result,"rawPair")[2])

    def test_collision_requires_two_distinct_references(self):
        r = fixture()
        for row in r:
            row["z"] = [0,0,12]
        r[0]["z"]=[4,4,0]
        result = compare(r,lambda a,b:[0,0,0])
        self.assertEqual(result["refs"]["support"],result["refs"]["denial"])
        self.assertEqual(len(set(deliver("q",result,3)["evidence"].values())),2)
        for row in r:
            row["scale"]=0
        one = compare(r,lambda *_:self.fail("Spurious denial"))
        self.assertEqual(joint.actions(one),[1])

    def test_v4_ceiling_and_oracle(self):
        old = pilot.historical()
        self.assertGreater(min(old["boxCeilings"]),5/6)
        for name in ("calibration","challenge"):
            self.assertGreater(old[name]["minGapOverDependence"],0)
            self.assertEqual(old[name]["trueStateAndReferences"]["totalCost"],0)
        self.assertEqual(old["challenge"]["trueState"]["errors"],["q18_0"])

    def test_side_envelope(self):
        rng = np.random.default_rng(777)
        for arm in joint.ARMS:
            x = joint.design(rng.uniform(-12,12,(1000,3)),arm)
            for _ in range(8):
                b = rng.normal(size=x.shape[-1])
                cap = joint.ceilings(b,arm)
                for k,v in joint.maxima(softmax(x@b)).items():
                    self.assertLessEqual(v,cap[k]+1e-12)

    def test_intercepts_free_even_at_high_penalty(self):
        y = np.array([0,0,0,0,1,1,2,3])
        x = joint.design(np.zeros((8,3)),"paired")
        b = joint.fit(x,y,100.)
        np.testing.assert_allclose(softmax(x@b)[0],np.bincount(y)/len(y),atol=1e-7)
        self.assertTrue(np.all(b[1::2]==0))

    def test_pair_term_learns_joint_distribution(self):
        x = joint.design(np.zeros((1,3)),"priorOnly")
        p = softmax(x@np.array([0.,0.,0.,0.,3.]))[0]
        self.assertGreater(p[3], (p[3]+p[1])*(p[3]+p[2]))
        self.assertAlmostEqual(p.sum(),1.)

    def test_outer_fold_labels_cannot_affect_own_predictions(self):
        _,labels = packet("calibration")
        groups = pilot.family_ids(list(labels))%joint.FOLDS
        y = pilot.label_array(labels,list(labels))
        x = joint.design(np.random.default_rng(791).normal(size=(48,3)),"paired")
        p,lambdas = joint.crossfit(x,y,groups)
        y[groups==2]=(y[groups==2]+1)%4
        r,other=joint.crossfit(x,y,groups)
        self.assertEqual(lambdas[2],other[2])
        np.testing.assert_array_equal(p[groups==2],r[groups==2])

    def test_frozen_predictions_ignore_evaluation_labels(self):
        examples,labels = packet("challenge")
        raw = {q:fixture() for q in labels}
        rows = {q:compare(v,lambda *_:[2.,0.,0.]) for q,v in raw.items()}
        settings = {a:{"coverageCutoff":.9, "slopesAndIntercepts":
                       [0.]*joint.design(np.zeros((1,3)),a).shape[-1]} for a in joint.ARMS}
        with patch("pilot.collect",return_value=(raw,rows)),patch("pilot.v4.classifier"), \
             patch("pilot.train",side_effect=AssertionError("Refit on challenge")):
            _,first = pilot.evaluate(examples,labels,None,settings)
            for key in labels.values():
                for m in key:
                    key[m]="N"
            _,second = pilot.evaluate(examples,labels,None,settings)
            self.assertEqual(first["traces"],second["traces"])
            self.assertEqual(first["metrics"]["paired"]["answered"],0)

    def test_fixed_coverage_includes_ties(self):
        self.assertEqual(joint.cutoff([.9,.3,.3,.1]),.3)


if __name__=="__main__":
    unittest.main()
