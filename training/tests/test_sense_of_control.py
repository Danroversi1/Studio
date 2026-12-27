import copy
import random
import unittest

from sims import sense_of_control as sim
from sims.lab_env import Lab as Before

CONFIG = {"h": 0.25, "direct": "mixture", "constant": None, "limit": 66, "safety_limit": 70, "wrong_credit": 0.0}


def made_up(information, seed):
    luck, runs = random.Random(seed), []
    for _ in sim.STARTS:
        weights = [round(luck.gauss(0, 0.3), 6) for _ in range(sim.SIZE)]
        weights[22] = 6.0  # one that does listen
        runs.append({"weights": weights, "sha256": sim.fingerprint(weights), "feasible": True})
    return {"config": {**CONFIG, "information": information}, "runs": runs}


class TheLab(unittest.TestCase):
    def test_with_checks_that_work_it_is_the_lab_of_round_81(self):
        world = sim.World(90000)

        class Old:
            def __init__(self, he):
                self.he = he

            def acts(self, sees):
                return self.he.acts(sees["told"], sees["hope"])

            def tells(self, sees):
                return self.he.tells(bool(sees["checked"]))

        weights = made_up("aligned", 1)["runs"][0]["weights"]
        new, old = sim.Lab(world.n), Before(world.n)
        seen = set()
        for day, row in enumerate(world.rows):
            def he(row=row, day=day):
                return sim.Armand(weights, row, 1.0, world.critical[day], 0.6, 0.0, 0.0, 0.2)

            one, two = new.finding(row, 1.0, he()), old.finding(row, 1.0, Old(he()))
            self.assertEqual((one["used"], one["told"], one["unwarned"]), (two["used"], two["told"], two["harm"]))
            seen.add(one["act"])
        self.assertIn("check", seen)
        self.assertEqual((new.record, new.warned, new.learned, new.his), (old.record, old.warned, old.learned, old.his))

    def test_the_cases_made_by_hand(self):
        self.assertEqual(sim.fixture_errors(), 0)

    def test_the_mandate_comes_before_the_money(self):
        self.assertLess(sim.rank((66.0, 9.0), 66), sim.rank((67.0, -9.0), 66))
        self.assertLess(sim.rank((900.0, -9.0), 1000), sim.rank((10.0, 0.0), 1000))

    def test_beliefs_start_afresh_every_four_weeks(self):
        heard = [True] * 4 + [False] * 28
        self.assertGreater(sim.beliefs(heard)[3], 0.74)
        self.assertEqual(sim.beliefs(heard)[4], sim.belief([False]))


class Audits(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bank = {"a": made_up("aligned", 1), "b": made_up("unavailable", 2)}
        cls.world, cls.state = sim.World(90001), {"practice": [90002], "selection": [90003]}
        cls.paths = sim.lives(cls.world, cls.bank["a"], cls.bank["b"])

    def integrity(self, world=None, paths=None, state=None):
        return sim.integrity_errors(world or self.world, paths or self.paths, self.bank, state or self.state, CONFIG)

    def test_they_find_nothing_when_all_is_well(self):
        self.assertEqual(self.integrity(), 0)
        self.assertEqual(sim.knowledge_errors(self.world, self.paths, self.bank["a"]), 0)
        self.assertEqual(sim.disconnected_errors(self.world, self.bank["a"], CONFIG), 0)

    def test_the_reports_do_matter_to_these_policies(self):
        got = sim.choices(self.world, self.paths, self.bank["a"])
        self.assertGreater(got["changed"], 5)

    def broken(self, part, value, condition="R"):
        paths = copy.deepcopy(self.paths)
        day = next(day for day in paths[0, condition, "T"] if day["checked"] and day["used"])
        day[part] = value
        return paths

    def test_they_notice_what_is_broken(self):
        self.assertGreater(self.integrity(paths=self.broken("caught", True)), 0)
        self.assertGreater(self.integrity(paths=self.broken("unwarned", 2)), 0)
        self.assertGreater(self.integrity(state={"practice": [90001], "selection": []}), 0)
        self.assertGreater(sim.knowledge_errors(self.world, self.broken("e", 0.123), self.bank["a"]), 0)
        world = copy.copy(self.world)
        world.orders = [list(range(8)), *self.world.orders[1:]]
        self.assertGreater(self.integrity(world=world), 0)
        real = sim.live
        try:  # somebody whispers how well checks really work
            sim.live = lambda world, clock, weights, e: real(world, clock, weights, [w - 0.5 for w in world.works])
            self.assertGreater(sim.knowledge_errors(self.world, self.paths, {"runs": [
                {"weights": sim.RESPONSIVE}] * 4}), 0)
        finally:
            sim.live = real

    def test_the_gains_are_counted_by_hand(self):
        got = sim.economics(self.world, self.paths, CONFIG)
        by_hand = 0.0
        for start in sim.STARTS:
            for clock, weight in sim.WEIGHTS.items():
                total = {name: sim.rebuilt(self.world, clock, self.paths[start, name, clock], CONFIG)
                         for name in ("R", *sim.SHUFFLED)}
                by_hand += weight / 4 * 1000 / 224 * (sum(total[name] for name in sim.SHUFFLED) / 8 - total["R"])
        self.assertAlmostEqual(got["timing_loss"], by_hand)

    def test_the_old_credit_is_paid_for_wrong_findings_only_when_asked(self):
        got = next(day for day in self.paths[0, "R", "Q"] if day["wrong_used"])
        for credit in (0.0, 1.0):
            posted = {name: amount for _, name, amount in sim.postings(self.world, "Q", [got], {**CONFIG, "wrong_credit": credit})}
            self.assertEqual(posted["use"], -credit)


class Learning(unittest.TestCase):
    def test_it_learns_a_whole_bank_and_refuses_a_missing_one(self):
        params = {
            "practice_count": 16, "selection_count": 8, "training_clock_cycle": list("QQCCQQTT"), "defaults": {"h": 0.25},
            "search": {"start_ids": [0, 1, 2, 3], "generations": 1, "tries": 6, "keep": 2, "batch": 4, "spread": 2.0, "size": 39},
            "policy_bank": {f"mandate_{name}": {"limit": 66, "safety_limit": 70, "wrong_credit": 0.0, "information": name}
                            for name in ("aligned", "unavailable")},
        }
        state = sim.train(params, list(range(90000, 90024)), {})
        arm = {"state": state, "mode": "objective_only", "safety_limit": 70, "wrong_credit": 0.0}
        self.assertIn("timing_loss_3", sim.run(arm, 90100))
        with self.assertRaises(KeyError):
            sim.run({**arm, "safety_limit": 1000}, 90100)
        with self.assertRaises(ValueError):
            sim.stories([1, 2, 3], "Q")


if __name__ == "__main__":
    unittest.main()
