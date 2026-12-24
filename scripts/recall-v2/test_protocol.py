"""Offline contract checks. No weights or actual benchmark inference."""
import copy
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from core import ARMS, calibrate, rank, report, stats, validate, validate_key, parse, dump, sha
import run


def sample():
    mem = [{"id": str(i), "text": "Remember this message " + str(i)} for i in range(5)]
    return [{"id": "test", "queries": [{"id":"left","text":"He did NOT call her."},
                                       {"id":"right","text":"She called him?"}], "memories": mem}]


class Protocol(unittest.TestCase):
    def test_screening_and_raw_words(self):
        calls, pairs = [], []
        class Vec:
            def __matmul__(self, other):
                return 0.2
        def embed(s):
            calls.append(s)
            return Vec()
        def rerank(q, s):
            pairs.append((q, s))
            return int(s[-1])
        results = rank(sample(), embed, rerank)
        self.assertEqual(len(calls),12)
        self.assertEqual(calls.count("He did NOT call her."),1)
        self.assertEqual(calls.count("She called him?"),1)
        self.assertEqual(len(pairs),6)
        self.assertEqual(results["left"]["sentence"][0][0],"0")
        self.assertEqual(results["left"]["reranked"][0][0],"2")
        self.assertFalse(any(s.endswith(("3","4")) for q,s in pairs))

    def test_no_labels_or_duplicate_inputs(self):
        packets=sample()
        validate(packets,1)
        with self.assertRaises(ValueError):
            validate(packets,1,["he did not call her."])
        with self.assertRaises(ValueError):
            validate_key(packets, {"left":None,"right":None})
        with self.assertRaises(ValueError):
            parse('{"left":null,"left":"1"}')
        for key,value in (("gold","1"),("id","right"),("text","She called him?")):
            changed=copy.deepcopy(packets)
            changed[0]["queries"][0][key]=value
            with self.assertRaises(ValueError):
                validate(changed,1)

    def test_no_answer_threshold_and_ties(self):
        key={"left":"0","right":None}
        ranks={q:{a:[("0",0.1)] for a in ARMS} for q in key}
        self.assertIsNone(calibrate(ranks,key)["reranked"])
        self.assertIsNone(stats(ranks,key,"sentence",None)["precision"])
        ranks["left"]["sentence"]=[("0",0.2)]
        self.assertEqual(calibrate(ranks,key)["sentence"],0.2)
        self.assertEqual(stats(ranks,key,"sentence",0.2)["acceptedHits"],1)
        self.assertEqual(stats(ranks,key,"sentence",0.1)["precision"],.5)

    def test_shortlist_misses_and_demotions_remain_visible(self):
        key={"x":"a","y":"b","z":"d","n":None}
        guesses={k:{a:[("a",3),("b",2),("c",1)] for a in ARMS} for k in key}
        for k in key:
            guesses[k]["reranked"]=[("b",3),("a",2),("c",1)]
        thresholds=dict.fromkeys(ARMS,0)
        result=report(guesses,key,thresholds)
        self.assertEqual(result["rawRescues"],["y"])
        self.assertEqual(result["rawRegressions"],["x"])
        self.assertEqual(result["shortlistMisses"],["z"])
        guesses["z"]["reranked"]=[("d",4)]
        with self.assertRaises(ValueError):
            report(guesses,key,thresholds)

    def test_private_commitment_rejects_substitution(self):
        with tempfile.TemporaryDirectory() as d:
            file=Path(d)/"temporary"
            file.write_bytes(dump(sample()))
            pin=sha(file.read_bytes())
            self.assertEqual(run.private(file,pin),sample())
            file.write_bytes(b"[]")
            with self.assertRaises(ValueError):
                run.private(file,pin)
        with self.assertRaises(ValueError):
            run.private("package.json","bad")

    def test_sealed_handoff_without_models_or_real_queries(self):
        packets, key = [], {}
        for i in range(20):
            packets.append({"id":str(i),
                            "memories":[{"id":str(j),"text":f"fake {i} memory {j}"} for j in range(5)],
                            "queries":[{"id":f"q{i}_{j}","text":f"fake {i} question {j}"} for j in range(2)]})
            key[f"q{i}_0"], key[f"q{i}_1"] = "0", None
        class Stub:
            def __matmul__(self, other):
                return .5
        with tempfile.TemporaryDirectory() as d:
            pin, lock, data, labels, predictions = (Path(d)/name for name in ("p","l","d","k","r"))
            pin.write_bytes(run.manifest())
            lock.write_bytes(dump({"pin":sha(pin.read_bytes()),"thresholds":dict.fromkeys(ARMS,0)}))
            lock_hash=sha(lock.read_bytes())
            data.write_bytes(dump(packets))
            with patch.object(run,"PIN",pin), patch.object(run,"LOCK",lock), patch.object(
                    run,"local",return_value=(lambda text:Stub(),lambda q,p:0)):
                ranks=run.run(["blind-rank","fake",lock_hash,data,sha(data.read_bytes()),sha(dump(key))])
                self.assertFalse(labels.exists())
                predictions.write_bytes(ranks)
                labels.write_bytes(dump(key))
                args=["blind-score",predictions,sha(ranks),data,labels,lock_hash]
                self.assertFalse(parse(run.run(args))["meetsPilotGate"])
                labels.write_bytes(dump({}))
                with self.assertRaisesRegex(ValueError,"Commitment mismatch"):
                    run.run(args)


if __name__=="__main__":
    unittest.main()
