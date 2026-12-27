import copy
import random
import unittest

from sims import cost_of_being_wrong as sim

BASE = {"direct": "mixture", "constant": None, "critical_tail": 0.01, "s": 1, "include_warned": False, "h": 0.25}


def fitted(seed=1, **changes):
    luck = random.Random(seed)
    weights = [round(luck.gauss(0, 2), 6) for _ in range(sim.SIZE)]
    return {"config": {**BASE, **changes}, "weights": weights, "sha256": sim.fingerprint(weights)}


class Numbers(unittest.TestCase):
    def test_a_lot_pays_only_when_it_is_ready_in_time(self):
        for clock, days, issued, draw, brings in (
            ("T", 3, True, 0.0, 0.8), ("T", 4, True, 0.0, 0.0), ("S", 10, True, 0.0, 0.8), ("S", 11, True, 0.0, 0.0),
            ("T", 0, True, 0.25, 0.0), ("T", 0, False, 0.0, 0.0), ("C", 60, True, 0.0, 0.0), ("F", 60, True, 0.9, 0.2),
            ("C", 45, True, 0.0, 0.05), ("Q", 0, True, 0.0, 0.0),
        ):
            self.assertAlmostEqual(sim.receipt(clock, days, issued, draw), brings)
        with self.assertRaises(TypeError):
            sim.receipt("T", 0, 1, 0.0)
        with self.assertRaises(TypeError):
            sim.receipt("T", True, True, 0.0)
        self.assertEqual([sim.terms(clock, 7) for clock in "TSF"], [0.0, 0.2, 0.2])
        self.assertAlmostEqual(sim.terms("C", 0) - sim.terms("C", 7), 0.0233333, 6)

    def test_sizes_are_those_of_the_registration(self):
        for critical, share, size, scale in ((False, 0.01, 0.2251, 0.02701), (True, 0.01, 0.4741, 0.03691),
                                             (True, 0.0, 0.2251, 0.02701), (True, 0.05, 1.4701, 0.07651)):
            self.assertAlmostEqual(sim.expected(critical, share)[0], size)
            self.assertAlmostEqual(sim.expected(critical, share)[1], scale)
        self.assertEqual(sim.severity(False, 0.9999, 0.5, 0.01), (5.0, 1.0))
        self.assertEqual(sim.severity(True, 0.995, 0.0, 0.01), (15.0, 1.0))
        self.assertEqual(sim.severity(True, 0.895, 0.0, 0.01)[0], 1.0)
        self.assertEqual(sim.direct({**BASE, "h": 1.6}, 5.0), 32.0)
        self.assertEqual(sim.direct({**BASE, "direct": "constant", "constant": 11}, 5.0), 11.0)

    def test_what_he_expects_leaves_out_trust_and_talent(self):
        self.assertAlmostEqual(sim.forecast(20), 0.8)
        self.assertEqual(sim.forecast(20), sim.forecast(20, expects=("regulator", "customer")))
        # Round 78 scaled his whole fear by 3/4 when any one of the four was taken away.
        self.assertNotAlmostEqual(sim.forecast(20, expects=("customer", "trust", "talent")), 0.6)
        self.assertAlmostEqual(sim.forecast(20, expects=("customer", "trust", "talent")), 0.8 * 5 / 9.2)
        self.assertEqual(sim.forecast(80, s=0), sim.forecast(20, s=0))

    def test_the_practice_plan_is_balanced(self):
        params = {"clocks": list("QCTSF"), "truthful": [0.2, 0.4, 0.6, 0.8]}
        plan = sim.stories(range(400), params)
        self.assertEqual({plan.count(None) or sum(s[1:] == (c, p) for s in plan) for c in "QCTSF" for p in (20, 40, 60, 80)},
                         {20})
        self.assertEqual(plan[5][1:], ("C", 40))


class Paths(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.world, cls.fit = sim.World(90000), fitted()
        cls.paths = sim.lives(cls.world, cls.fit)
        cls.lost = sim.losses(cls.world, cls.paths, BASE)

    def test_every_world_has_200_days_and_seven_openings(self):
        self.assertEqual(len(self.world.rows), 200)
        self.assertEqual(len(self.world.chances), 7)

    def test_the_audits_find_nothing(self):
        self.assertEqual(sim.hidden_changes(self.world, self.paths, self.lost, BASE), 0)
        self.assertEqual(sim.deaf_changes(self.world, {"mix_0025": self.fit, "s_zero": fitted(2, s=0)}), 0)
        self.assertEqual(sim.leaks(self.world, self.paths, self.fit), 0)
        self.assertEqual(sim.account_errors(self.world, self.paths, BASE), 0)
        self.assertEqual(sim.channel_errors(self.world, self.paths, self.fit), 0)
        self.assertEqual(sim.time_errors(self.world, self.paths, BASE), 0)

    def test_the_audits_can_find_something(self):
        def broken(change):
            paths = copy.deepcopy(self.paths)
            change(paths)
            return paths

        def swap(paths):
            day = next(d for d in paths[40, "over", "Q"] if d["act"] == "rely")
            day["act"] = "aside"

        def peek(paths):
            day = next(d for d in paths[40, "right", "Q"] if d["inputs"])
            day["inputs"] = (*day["inputs"][:5], 0.123, *day["inputs"][6:])

        def late(paths):
            day = min(self.world.chances)
            paths[40, "right", "S"][day].update(act="aside", issued=True, checked=False)
            self.world.bids[day] = 0.0

        self.assertGreater(sim.hidden_changes(self.world, broken(swap), self.lost, BASE), 0)
        self.assertGreater(sim.leaks(self.world, broken(peek), self.fit), 0)
        bids = list(self.world.bids)
        self.assertGreater(sim.time_errors(self.world, broken(late), BASE), 0)
        self.world.bids = bids
        everyone = {"mix_0025": self.fit, "s_zero": fitted(2)}  # one that does listen, where none should
        self.assertGreater(sim.deaf_changes(self.world, everyone), 0)

    def test_he_cannot_see_whether_a_finding_is_wrong(self):
        base, other, met = self.paths[40, "over", "T"], copy.copy(self.world), 0
        for day in (d for d, shaky in enumerate(self.world.shaky) if shaky and base[d]["act"]):
            other.rows = list(self.world.rows)
            row = other.rows[day]
            other.rows[day] = (row[0], 0.99 if row[1] < 0.5 else 0.0, *row[2:])
            again = sim.live(other, "T", sim.steady(60), self.fit["weights"], sim.forecast)
            if again[day]["act"]:  # a wrong finding that Jacques catches never reaches him
                met += 1
                self.assertEqual(again[day]["act"], base[day]["act"])
        self.assertGreater(met, 10)

    def test_the_gap_is_counted_by_hand(self):
        out = sim.economics(self.world, self.paths, self.lost)
        by_hand = 0.0
        for society, clock, weight in ((p, c, w) for p in (40, 60) for c, w in (("Q", 0.5), ("C", 0.25), ("T", 0.25))):
            total = {reading: sim.rebuilt(self.world, clock, society, self.paths[society, reading, clock], BASE)
                     for reading in ("under", "right", "over")}
            by_hand += weight / 2 * 5 * ((total["under"] + total["over"]) / 2 - total["right"])
        self.assertAlmostEqual(out["cost_loss"], by_hand)

    def test_a_copy_that_swaps_nothing_is_the_real_thing(self):
        class Never(random.Random):
            def random(self):
                return 0.9

        real, sim.random.Random = random.Random, Never
        try:
            copies = sim.shuffles(self.world, self.fit)
        finally:
            sim.random.Random = real
        self.assertAlmostEqual(copies["shuffled_0"], sim.economics(self.world, self.paths, self.lost)["cost_loss"])

    def test_warned_mistakes_cost_only_where_they_should(self):
        got = {"act": "rely", "told": True, "used": True, "checked": False, "issued": True, "harm": False,
               "wrong_used": True, "bare": False, "needless": False, "inputs": None}
        names = {name for _, name, _ in sim.postings(self.world, "Q", 40, [got], BASE)}
        self.assertEqual(names, {"warning", "use"})
        names = {name for _, name, _ in sim.postings(self.world, "Q", 40, [got], {**BASE, "include_warned": True})}
        self.assertEqual(names, {"warning", "use", "direct"})


class Learning(unittest.TestCase):
    def test_it_learns_a_whole_bank_and_refuses_a_missing_one(self):
        params = {
            "practice_count": 20, "selection_count": 20, "clocks": list("QCTSF"), "truthful": [0.2, 0.4, 0.6, 0.8],
            "defaults": {"direct": "mixture", "critical_tail": 0.01, "s": 1, "include_warned": False},
            "search": {"starts": 2, "generations": 1, "tries": 4, "keep": 2, "batch": 4, "spread": 2.0, "size": 35},
            "policy_bank": {"mix_0025": {"h": 0.25}, "mix_1100": {"h": 11}},
        }
        state = sim.train(params, list(range(90000, 90040)), {})
        self.assertEqual(set(state[sim.NAME]["fits"]), {"mix_0025", "mix_1100"})
        arm = {"state": state, "primary_fit": "mix_0025"}
        self.assertEqual(sim.run({**arm, "mode": "price_only", "h": 0.25}, 90100),
                         sim.run({**arm, "mode": "fit_only", "fit": "mix_0025"}, 90100))
        with self.assertRaises(KeyError):
            sim.run({**arm, "mode": "fit_only", "fit": "flat_11"}, 90100)
        with self.assertRaises(StopIteration):
            sim.run({**arm, "mode": "price_only", "h": 5.5}, 90100)


if __name__ == "__main__":
    unittest.main()
