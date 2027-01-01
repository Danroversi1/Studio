import random
import unittest

from sims import agent_lab
from sims.agent_lab import OURS, Lab, over
from sims.the_middle import NUMBERS


def small(way, **ours):
    return {"way": way, "ours": {"agents": 40, **ours}}


class AgentLabTest(unittest.TestCase):
    def test_a_miss_is_as_common_as_the_benchmark_says(self):
        rng = random.Random(1)
        for alike in (0.0, 0.64, 0.99):
            share = sum(over(rng.gauss(0, 1), rng.gauss(0, 1), alike, 0.281) for _ in range(20000)) / 20000
            self.assertAlmostEqual(share, 0.281, delta=0.015)

    def test_two_that_are_alike_miss_the_same(self):
        rng = random.Random(2)

        def both(alike):
            hits = 0
            for _ in range(20000):
                hard = rng.gauss(0, 1)
                hits += all(over(hard, rng.gauss(0, 1), alike, 0.3) for _ in range(2))
            return hits / 20000

        self.assertAlmostEqual(both(0.0), 0.09, delta=0.01)
        self.assertGreater(both(0.999), 0.28)

    def test_an_agent_who_misses_what_people_found_and_what_they_did_not(self):
        """The benchmark's own split: 20.4% of what people found, 35.8% of what they did not."""
        rng, agent, his = random.Random(3), OURS["alike"], OURS["his_alike"] ** 2 / OURS["alike"]
        met, missed = [0, 0], [0, 0]
        for _ in range(60000):
            hard = rng.gauss(0, 1)
            person = over(hard, rng.gauss(0, 1), his, 0.5)
            met[person] += 1
            missed[person] += over(hard, rng.gauss(0, 1), agent, OURS["misses"])
        self.assertAlmostEqual(missed[0] / met[0], 0.204, delta=0.015)
        self.assertAlmostEqual(missed[1] / met[1], 0.358, delta=0.015)

    def test_nobody_checks_more_than_a_week_holds(self):
        lab = Lab({**NUMBERS, **OURS, "checks": 3})
        lab.new_week()
        rng = random.Random(4)
        for _ in range(200):
            *_, for_no, _, chain = agent_lab.draws(rng)
            lab.passes(True, False, True, True, for_no, chain)
        self.assertEqual(min(lab.left.values()), 0)

    def test_johnny_learns_nothing_from_what_he_only_signed_off(self):
        lab = Lab({**NUMBERS, **OURS})
        lab.new_week()
        before, rng = str(lab.his), random.Random(5)
        for _ in range(50):
            *_, for_no, _, chain = agent_lab.draws(rng)
            lab.passes(True, True, None, False, for_no, chain)
        self.assertEqual(str(lab.his), before)

    def test_agents_who_miss_nothing_leave_nothing_out(self):
        row = agent_lab.run(small("agents", misses=1e-9, alarms=0.0), 110001)
        self.assertEqual((row["missing"], row["lost_nobody"]), (0.0, 0.0))

    def test_every_harm_has_one_place_where_it_was_lost(self):
        for way in ("people", "agents", "blindly", "checked"):
            row = agent_lab.run(small(way), 110002)
            self.assertAlmostEqual(row["harm"], row["lost_nobody"] + row["lost_knowing"], places=6)
            self.assertAlmostEqual(row["lost_knowing"], sum(row[f"lost_{who}"] for who in ("johnny", "jacques", "armand")),
                                   places=6)

    def test_an_agent_who_checks_for_them_stops_nothing_it_cannot_see(self):
        blind = agent_lab.run(small("agents", helped=True, misses=1 - 1e-9), 110005)
        alone = agent_lab.run(small("agents", misses=1 - 1e-9), 110005)
        self.assertEqual(blind, alone)

    def test_checking_costs_a_third_of_the_work(self):
        self.assertEqual(agent_lab.run(small("checked", agents=30), 110003)["made"], 20)

    def test_the_same_seed_gives_the_same_lab(self):
        self.assertEqual(agent_lab.run(small("agents"), 110004), agent_lab.run(small("agents"), 110004))


if __name__ == "__main__":
    unittest.main()
