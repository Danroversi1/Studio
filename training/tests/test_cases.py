import json
import unittest

from cases import check


class CasesTest(unittest.TestCase):
    def test_a_certain_model_expects_every_case(self):
        self.assertEqual(check.middle(1.0, 8), (8, 8))

    def test_the_middle_of_a_fair_coin(self):
        self.assertEqual(check.middle(0.5, 8), (1, 7))

    def test_all_sixteen_cases_are_coded_and_linked(self):
        cases = [case for name in ("cases.json", "second_cases.json")
                 for case in json.loads((check.HERE / name).read_text())]
        self.assertEqual(len({case["case"] for case in cases}), 16)
        for case in cases:
            self.assertIn(case["lost_at"], ("source", "middle", "top"))
            self.assertTrue(case["source"].startswith("https://"))

    def test_the_second_eight_fit_the_rebuilt_chain_and_not_the_old_one(self):
        cases = json.loads((check.HERE / "second_cases.json").read_text())
        for name, fits in (("second_prediction.json", True), ("prediction.json", False)):
            model = json.loads((check.HERE / name).read_text())
            self.assertEqual(check.compare(model, cases)["passed"], fits)

    def test_the_committed_prediction_reruns(self):
        self.assertEqual(check.predict(), json.loads((check.HERE / "prediction.json").read_text()))


if __name__ == "__main__":
    unittest.main()
