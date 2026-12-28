import random
import unittest

from sims import who_read_it
from sims.the_middle import NUMBERS
from sims.who_read_it import OURS, Lab


def lab(way, seed=1, **ours):
    return who_read_it.run({"way": way, "ours": {"agents": 40, "helped": True, **ours}}, seed)


class WhoReadItTest(unittest.TestCase):
    def test_at_the_same_rate_people_and_agents_miss_the_same_findings(self):
        for seed in range(4):
            for rate in (0.10, 0.281):
                people = lab("people", seed, own_misses=rate)
                agents = lab("agents", seed, agents=OURS["people"], writer_misses=rate)
                self.assertEqual(people["missed"], agents["missed"])

    def test_nothing_is_dropped_when_agents_drop_nothing(self):
        result = lab("agents", drops=0.0)
        self.assertEqual((result["omitted"], result["machine"]), (0, 0))
        self.assertGreater(lab("agents", drops=0.3)["omitted"], 0)

    def test_every_loss_is_counted_once(self):
        result = lab("agents")
        self.assertAlmostEqual(result["harm"], result["nobody"] + result["knowing"])
        self.assertAlmostEqual(result["machine"], result["unopened"] + result["misread"])
        self.assertLessEqual(result["machine"], result["nobody"])

    def test_better_writers_leave_reviewers_and_helpers_as_they_were(self):
        """Reviewers and helpers have rates of their own, so with no review and no help nothing but the writer counts."""
        sharp, blunt = (lab("agents", helped=False, writer_misses=0.1, helper_misses=rate) for rate in (0.001, 0.999))
        self.assertEqual(sharp, blunt)
        self.assertNotEqual(lab("agents", helper_misses=0.001), lab("agents", helper_misses=0.999))

    def test_a_warning_that_is_missing_from_the_summary_as_often_as_the_benchmark_says(self):
        missing = [lab("agents", seed, agents=400)["missed"] + lab("agents", seed, agents=400)["omitted"]
                   for seed in range(12)]
        self.assertAlmostEqual(sum(missing) / len(missing) / 150, 0.367, delta=0.03)

    def test_a_second_agent_puts_some_back(self):
        self.assertEqual(lab("agents")["restored"], 0)
        self.assertGreater(lab("checked")["restored"], 0)

    def test_a_written_warning_reaches_armand_when_nobody_asks(self):
        def reaches(asks):
            told, rng = 0, random.Random(3)
            for _ in range(300):
                chain = Lab({**NUMBERS, **OURS, "cares": 0.0, "asks": asks})
                chain.new_week()
                chain.learned["jacques"]["silent"] = 5.0
                *_, for_no, _, links = who_read_it.draws(rng)
                before = sum(chain.warned["jacques"])
                chain.passes(True, False, True, True, False, for_no, links)
                told += sum(chain.warned["jacques"]) > before
            return told

        self.assertGreater(reaches(False), 0)
        self.assertEqual(reaches(True), 0)

    def test_an_agents_warning_teaches_johnny_nothing_about_speaking_up(self):
        for his_own in (False, True):
            chain, rng = Lab({**NUMBERS, **OURS}), random.Random(4)
            chain.new_week()
            before = str(chain.his)
            for _ in range(20):
                *_, for_no, _, links = who_read_it.draws(rng)
                chain.passes(True, True, True, True, his_own, for_no, links)
            self.assertEqual(str(chain.his) != before, his_own)

    def test_a_withheld_finding_is_not_used(self):
        self.assertLess(lab("agents", helped=False, withheld=True)["used_week"], lab("agents", helped=False)["used_week"])


if __name__ == "__main__":
    unittest.main()
