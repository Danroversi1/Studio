"""Small fabricated shortcut probes. No study inputs are used here."""
import json
import unittest

from artifact import audit


def mock():
    # Each question and each text set appears equally often with either label.
    return [dict(frame=f, label=y, question=["Which port?", "Which door?"][q],
                 texts=[["The door opened.", "A port closed."][q ^ y], "A light was lit."],
                 private_label_hint=y)
            for f in range(32) for q in range(2) for y in range(2)]


class AuditChecks(unittest.TestCase):
    def setUp(self):
        self.rows = mock()

    def test_matched_marginals_and_shortcut_control(self):
        result = audit(self.rows)
        self.assertTrue(result["passes"])
        self.assertEqual(result["shortcutControl"]["balancedAccuracy"], 1)
        self.assertEqual(json.loads(json.dumps(result)), result)
        self.assertEqual(audit(reversed(self.rows)), result)
        for score in result["methods"].values():
            self.assertEqual(score["balancedAccuracy"], .5)
            self.assertEqual(score["templateInterval"], [.5, .5])
            self.assertEqual(score["hits"], 64)
            self.assertEqual(score["n"], 128)
            self.assertEqual(score["ties"], 128)
            self.assertEqual(score["identicalTrainingModels"], 8)

    def test_receipt_bigram_artifact_without_unigram_difference(self):
        for r in self.rows:
            r["texts"].append(["Alex met Val", "Val met Alex"][r["label"]])
        result = audit(self.rows)
        self.assertFalse(result["passes"])
        for k in ("receiptNgrams", "pooledNgrams"):
            self.assertEqual(result["methods"][k]["balancedAccuracy"], 1.)
        for k in ("questionNgrams", "pooledUnigrams"):
            self.assertEqual(result["methods"][k]["balancedAccuracy"], .5)

    def test_query_only_shortcut_and_held_out_vocabulary(self):
        for r in self.rows:
            r["question"] += f' token{r["frame"]}unique{r["label"]}'
        self.assertTrue(audit(self.rows)["passes"])
        for r in self.rows:
            r["question"] += [" wind", " rain"][r["label"]]
        result = audit(self.rows)
        self.assertFalse(result["passes"])
        self.assertEqual(result["methods"]["questionNgrams"]["balancedAccuracy"], 1.)
        self.assertEqual(result["methods"]["receiptNgrams"]["balancedAccuracy"], .5)

    def test_reject_missing_class_in_a_cluster(self):
        with self.assertRaises(ValueError):
            audit([r for r in self.rows if r["frame"] or r["label"]])


if __name__ == "__main__":
    unittest.main()
