import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from sims import carried_trust
from trainloop import __main__ as cli
from trainloop import score, simulate, spec

SIM = 'def run(params, seed):\n    return {"x": params["lift"] + (seed % 3) * 0.1}\n'


class LoopTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "rounds/demo").mkdir(parents=True)
        (self.root / "fake_sim.py").write_text(SIM)
        self.spec = {
            "question": "?", "simulator": {"module": "fake_sim", "files": ["fake_sim.py"]},
            "seeds": [1, 2, 3, 4], "smoke_seeds": [90], "arms": {"off": {"lift": 0}, "on": {"lift": 1}},
            "gates": [{"id": "g", "claim": "on beats off", "metric": "x", "arm": "on", "minus": "off",
                       "op": ">=", "threshold": 0.5, "min_seed_share": 1.0}],
        }
        self.write()
        sys.path.insert(0, str(self.root))
        self.addCleanup(sys.path.remove, str(self.root))
        self.addCleanup(sys.modules.pop, "fake_sim", None)
        for target in ((spec, "ROOT", self.root), (cli, "ROOT", self.root),
                       (cli, "LOG", self.root / "results/log.jsonl"), (simulate, "ROOT", self.root)):
            patch = mock.patch.object(*target)
            patch.start()
            self.addCleanup(patch.stop)
        self.git("init", "-q")

    def git(self, *args):
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid",
                        "-c", "commit.gpgsign=false", *args], cwd=self.root, check=True, capture_output=True)

    def write(self):
        (self.root / "rounds/demo/round.json").write_text(json.dumps(self.spec))

    def cli(self, action):
        with mock.patch("builtins.print"):
            return cli.main([action, "demo", "--workers", "1"])

    def register(self):
        self.cli("register")
        self.git("add", ".")
        self.git("commit", "-qm", "register")

    def test_refuses_without_committed_registration(self):
        with self.assertRaisesRegex(spec.RoundError, "no registration"):
            self.cli("run")
        self.cli("register")
        with self.assertRaisesRegex(spec.RoundError, "Commit the registration"):
            self.cli("run")

    def test_moving_the_pass_mark_is_refused(self):
        self.register()
        self.spec["gates"][0]["threshold"] = 0.1
        self.write()
        for action in ("run", "register"):
            with self.assertRaisesRegex(spec.RoundError, "changed"):
                self.cli(action)

    def test_changing_the_simulator_is_refused(self):
        self.register()
        (self.root / "fake_sim.py").write_text(SIM + "# edit\n")
        with self.assertRaisesRegex(spec.RoundError, "changed"):
            self.cli("run")

    def test_run_logs_once_then_verifies(self):
        self.register()
        self.assertEqual(self.cli("run"), 0)
        self.assertEqual([row["passed"] for row in cli.log_lines()], [True])
        with self.assertRaisesRegex(spec.RoundError, "already has a result"):
            self.cli("run")
        self.assertEqual(self.cli("verify"), 0)
        path = self.root / "results/demo.json"
        saved = json.loads(path.read_text())
        saved["results"]["on"]["1"]["x"] = 9
        path.write_text(json.dumps(saved))
        self.assertEqual(self.cli("verify"), 1)

    def test_failure_is_logged(self):
        self.spec["gates"][0]["threshold"] = 5
        self.write()
        self.register()
        self.cli("run")
        self.assertEqual([row["passed"] for row in cli.log_lines()], [False])

    def test_command_simulator_gets_no_credentials(self):
        code = ("import json,os,sys;d=json.load(sys.stdin);"
                "print(json.dumps({'x':d['seed'],'keys':sum('KEY' in k for k in os.environ)}))")
        with mock.patch.dict("os.environ", {"SOME_API_KEY": "secret"}):
            _, _, metrics = simulate.run_one(({"command": [sys.executable, "-c", code]}, "a", {}, 7))
        self.assertEqual(metrics, {"x": 7.0, "keys": 0.0})

    def test_python_simulator_is_offline(self):
        (self.root / "fake_sim.py").write_text(
            'import socket\ndef run(params, seed):\n    socket.create_connection(("example.invalid", 80))\n')
        with self.assertRaisesRegex(spec.RoundError, "offline"):
            simulate.run_one(({"module": "fake_sim"}, "a", {}, 1))

    def test_a_mean_alone_does_not_pass(self):
        gate = {"id": "g", "metric": "x", "arm": "a", "op": ">=", "threshold": 0.5, "min_seed_share": 0.5}
        rows = {str(i): {"x": v} for i, v in enumerate([10, 0, 0, 0, 0, 0])}
        self.assertFalse(score.score_gate(gate, {"a": rows})["passed"])


class CarriedTrustTest(unittest.TestCase):
    ARM = {"carry": True, "kept_rate": 0.15, "broken_rate": 0.3, "foresight": 0.9,
           "days": 20, "train_seasons": 3, "test_seasons": 2}

    def test_same_seed_same_result(self):
        self.assertEqual(carried_trust.run(self.ARM, 5), carried_trust.run(self.ARM, 5))
        self.assertNotEqual(carried_trust.run(self.ARM, 5), carried_trust.run(self.ARM, 6))

    def test_first_move_can_be_exploratory(self):
        johnny = carried_trust.Johnny(0.9, carried_trust.random.Random(1))
        action = johnny.choose("new", 3, explore=1.0)
        johnny.learn("new", action, 1.0, None, 0, 0.5, 0.9)
        self.assertEqual(johnny.q["new"][action], 0.5)

    def test_trust_moves_only_on_promises(self):
        marie = carried_trust.Marie(self.ARM)
        marie.evening(carried_trust.NO, False)
        marie.evening(carried_trust.MAYBE, False)
        self.assertEqual(marie.trust, carried_trust.START_TRUST)
        marie.evening(carried_trust.PROMISE, False)
        self.assertAlmostEqual(marie.trust, 0.42)

    def test_reset_arm_forgets_overnight(self):
        marie = carried_trust.Marie({**self.ARM, "carry": False})
        marie.evening(carried_trust.PROMISE, False)
        marie.morning()
        self.assertEqual(marie.trust, carried_trust.START_TRUST)


if __name__ == "__main__":
    unittest.main()
