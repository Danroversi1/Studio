import json
import unittest
from unittest import mock

import numpy

from sims import control_again as sim
from sims import sense_of_control as before
from sims.action_values import check_inputs, warn_inputs

CONFIG = {"h": 0.25, "direct": "mixture", "constant": None, "safety_limit": 66, "wrong_use_credit": 0.0,
          "information": "aligned"}
MIXED = [round(w, 3) for w in numpy.random.default_rng(3).normal(0, 0.3, 39)]


class TheBridge(unittest.TestCase):
    def test_the_days_add_up_to_what_round_82_learned_from(self):
        for credit in (0.0, 1.0):
            config = {**CONFIG, "wrong_use_credit": credit}
            for seed, clock in ((110000, "Q"), (110001, "C"), (110002, "T")):
                world = before.World(seed)
                days = before.live(world, clock, MIXED, before.feels(world.caught))
                self.assertAlmostEqual(sum(sim.losses(world, clock, days, config)),
                                       before.hoped(world, clock, days, config)[1], places=9)

    def test_the_learner_reads_the_weights_as_armand_does(self):
        world = before.World(110003)
        for got in before.live(world, "T", MIXED, before.feels(world.caught)):
            if not got["act"]:
                continue
            x, e, w = numpy.array([got["inputs"]]), numpy.array([got["e"]]), numpy.array(MIXED)
            he = before.Armand(MIXED, world.rows[0], x[0, 3] + 1, *x[0, 4:8], got["e"], noise=0.0)
            scores = {"rely": (x @ w[:11])[0], "check": (check_inputs(x, e) @ w[11:26])[0], "aside": 0.0}
            self.assertEqual(he.acts(*x[0, 1:3]), max(scores, key=scores.get))
            self.assertEqual(he.tells(True), bool((warn_inputs(x, numpy.array([1.0])) @ w[26:])[0] > 0))

    def test_only_his_own_chance_is_fresh(self):
        world = before.practice_world(110004)
        saved = json.dumps(world.rows)
        rows = [sim.tried((CONFIG, [0.0] * 39, [(110004, "Q")], [0, 0, again, 0])) for again in range(2)]
        self.assertEqual(json.dumps(world.rows), saved)
        self.assertFalse(numpy.array_equal(rows[0][:, 2], rows[1][:, 2]))
        self.assertEqual({0.0, 1.0, 2.0}, set(rows[0][:, 2]))

    def test_the_bank_fits_round_82s_judge(self):
        params = {"practice_count": 16, "start_ids": [0], "training_clock_cycle": list("QQCCQQTT"),
                  "defaults": {"h": 0.25}, "policy_bank": {"one": {k: CONFIG[k] for k in (
                      "safety_limit", "wrong_use_credit", "information")}, "two": {
                          "safety_limit": 1000, "wrong_use_credit": 0.0, "information": "unavailable"}}}
        with mock.patch.object(before, "STARTS", (0,)):
            bank = sim.train(params, list(range(110000, 110016)), None)[before.NAME]["bank"]
        self.assertEqual(bank["two"]["runs"][0]["price"], 0.0)
        self.assertEqual(bank["two"]["runs"][0]["weights"][22:26], [0.0] * 4)
        self.assertEqual(before.fingerprint(json.loads(json.dumps(bank["one"]["runs"][0]["weights"]))),
                         bank["one"]["runs"][0]["sha256"])


if __name__ == "__main__":
    unittest.main()
