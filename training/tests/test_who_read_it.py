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
                agents = lab("agents", seed, agents=OURS["people"], misses=rate)
                self.assertEqual(people["missed"], agents["missed"])

    def test_nothing_is_dropped_when_agents_drop_nothing(self):
        result = lab("agents", drops=0.0)
        self.assertEqual((result["dropped"], result["machine"]), (0, 0))
        self.assertGreater(lab("agents", drops=0.3)["dropped"], 0)

    def test_every_loss_is_counted_once(self):
        result = lab("agents")
        self.assertAlmostEqual(result["harm"], result["nobody"] + result["knowing"])
        self.assertLessEqual(result["machine"], result["nobody"])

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
