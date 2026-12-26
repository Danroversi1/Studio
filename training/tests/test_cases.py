import json
import unittest

from cases import check


class CasesTest(unittest.TestCase):
    def test_a_certain_model_expects_every_case(self):
        self.assertEqual(check.middle(1.0, 8), (8, 8))

    def test_the_middle_of_a_fair_coin(self):
        self.assertEqual(check.middle(0.5, 8), (1, 7))

    def test_all_eight_cases_are_coded_and_linked(self):
        cases = json.loads((check.HERE / "cases.json").read_text())
        self.assertEqual(len(cases), 8)
        for case in cases:
            self.assertIn(case["lost_at"], ("source", "middle", "top"))
            self.assertTrue(case["source"].startswith("https://"))

    def test_the_committed_prediction_reruns(self):
        self.assertEqual(check.predict(), json.loads((check.HERE / "prediction.json").read_text()))


if __name__ == "__main__":
    unittest.main()
