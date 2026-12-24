import unittest
from fixture import generate, engine
from memory import project, recall
from run_study import rates, check_record
from belief import update


class TestMemory(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases,cls.key=generate()
        cls.case=cls.cases[0]
        cls.frame=project([cls.case])[0]

    def test_scope_clocks_and_metadata(self):
        self.assertEqual(len(self.frame["receipts"]),5)
        for r in self.frame["receipts"]:
            self.assertEqual(r["reader"],"observer")
            self.assertGreater(r["received"]["day"],r["occurred"]["day"])
            self.assertTrue(r["sourceRef"])

    def test_counts(self):
        for i in range(32):
            pool=[g for g in self.key.values() if g["frame"]==i]
            self.assertEqual([sum(r["kind"]==k for r in pool)
                              for k in ("dispute","support","denial","empty")],[12,4,4,4])

    def test_no_verdict_or_implied_stance(self):
        q=self.case["question"]
        features={s:{} for s in self.case["words"]+[engine.hypothesis(q)]}
        calls=[]
        def dummy(premise,claim):
            calls.append(premise)
            return [1.,1.,1.]
        packet=recall(self.frame,q,features,dummy)
        self.assertEqual(calls,self.case["words"])
        self.assertTrue(all(k not in packet for k in ("state","verdict","belief","decision")))
        self.assertTrue(all(r["support"]!=r["denial"] for r in packet["links"]))
        self.assertTrue(all(len(v)==3 for v in packet["candidates"].values()))
        self.assertTrue(all("stance" not in r for r in packet["receipts"]))
        with self.assertRaises(ValueError):
            update("observer",q,packet["receipts"],{})
        self.assertFalse(any(r["id"].endswith("another") for r in packet["receipts"]))

    def test_no_citation_credit_for_wrong_pair(self):
        data=[dict(cue=.8,exact=False,ranks={"support":1,"denial":2}),
              dict(cue=.5,exact=False,ranks={"support":1})]
        rateset=rates(data)
        self.assertEqual(rateset["both@3"]["hits"],1)
        self.assertEqual(rateset["wrongPair0.5"]["hits"],1)
        self.assertEqual(rateset["falsePair0.5"]["hits"],1)
        self.assertEqual(rateset["truePair0.5"]["hits"],0)


    def test_character_interpretations_are_bound_to_delivery(self):
        from belief import interpret
        from copy import deepcopy
        q=self.case["question"]
        features={s:{} for s in self.case["words"]+[engine.hypothesis(q)]}
        p=recall(self.frame,q,features,lambda *_:[0.,0.,0.])
        scope={k:p[k] for k in ("question","reader","project","branch","asOf")}
        ids=[r["id"] for r in p["receipts"]]
        reads={k:dict(stance="neutral") for k in ids}
        reads[ids[0]]=dict(stance="support",lineage="root1")
        reads[ids[1]]=dict(stance="denial",lineage="root2")
        trust={r["sourceRef"]:v for r,v in zip(p["receipts"],[.8,.75])}
        result=interpret(p,scope,reads,trust)
        self.assertTrue(result["sawBoth"])
        self.assertAlmostEqual(result["posterior"],4/7)
        self.assertEqual(interpret(p,scope,{**reads,ids[2]:dict(stance="uncertain")},trust)["decision"],"defer")
        with self.assertRaises(ValueError):
            interpret(p,dict(scope,branch="other"),reads,trust)
        with self.assertRaises(ValueError):
            interpret(p,scope,dict(reads,unseen=dict(stance="support")),trust)
        with self.assertRaises(ValueError):
            interpret(p,scope,{ids[0]:reads[ids[0]]},trust)
        late=deepcopy(p)
        late["receipts"][0]["received"]=scope["asOf"]
        with self.assertRaises(ValueError):
            interpret(late,scope,reads,trust)


if __name__=="__main__":
    unittest.main()
