import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from sims import carried_trust, fresh_years, he_changes, his_word, kept_offers, more_chances
from trainloop import __main__ as cli
from trainloop import again, checkpoint, memories, score, scorecard, simulate, spec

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
            "sensitivity": [{"assumption": "lift", "gate": "g", "authored": 1, "values": [0, 1], "set": {"lift": "VALUE"}}],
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

    def test_only_a_rare_and_small_difference_counts_as_rounding(self):
        base = {"results": {"on": {str(i): {"x": float(i % 7), "won": 100.0 * (i % 2)} for i in range(1000)}},
                "score": {"passed": True, "mean": 1.0}}

        def same(change):
            new = json.loads(json.dumps(base))
            change(new)
            return bool(again.same_but_for_rounding(base, new))

        def add(new, life, metric, by):
            new["results"]["on"][str(life)][metric] += by

        self.assertTrue(same(lambda new: add(new, 5, "x", 0.0003)))
        self.assertTrue(same(lambda new: add(new, 4, "won", 100.0)))           # one tie falls the other way
        self.assertFalse(same(lambda new: add(new, 4, "x", 50.0)))             # one life that moves the average
        self.assertFalse(same(lambda new: [add(new, i, "x", 0.0003) for i in range(3)]))
        self.assertFalse(same(lambda new: new["score"].update(passed=False)))
        self.assertFalse(same(lambda new: new["score"].update(mean=1.01)))
        self.assertFalse(same(lambda new: new.pop("score")))

    def test_reports_where_the_conclusion_flips(self):
        self.spec["sensitivity"][0]["set"] = {"lift": 0, "extra": "VALUE"}
        self.spec["sensitivity"][0]["values"] = [-1, 0.5, 1, 2]
        self.spec["gates"][0].pop("minus")
        (self.root / "fake_sim.py").write_text(
            "def run(params, seed):\n    return {'x': params['lift'] + params.get('extra', 0) + (seed % 2) * 0.1 - 0.05}\n")
        self.write()
        self.register()
        self.cli("run")
        found = json.loads((self.root / "results/demo.json").read_text())["sensitivity"][0]
        self.assertEqual([p["verdict"] for p in found["points"]], ["reversed", "unclear", "holds", "holds"])
        self.assertEqual(found["verdict_changes_between"], [[-1, 0.5], [0.5, 1]])
        self.assertEqual(self.cli("verify"), 0)

    def test_new_rounds_must_test_an_assumption(self):
        del self.spec["sensitivity"]
        self.write()
        with self.assertRaisesRegex(spec.RoundError, "sensitivity"):
            self.cli("register")

    def test_histories_wear_out(self):
        self.register()
        body = json.dumps(self.spec)
        for i in range(3):
            (self.root / f"rounds/r{i}").mkdir()
            (self.root / f"rounds/r{i}/round.json").write_text(body)
        spec.register("r0")
        spec.register("r1")
        with self.assertRaisesRegex(spec.RoundError, "fresh"):
            spec.register("r2")

    def test_failure_is_logged(self):
        self.spec["gates"][0]["threshold"] = 5
        self.write()
        self.register()
        self.cli("run")
        self.assertEqual([row["passed"] for row in cli.log_lines()], [False])

    def learner(self, name, train_on, parent=None):
        (self.root / "fake_sim.py").write_text(
            "def train(params, seeds, state):\n    return {'sum': sum(seeds) + (state['sum'] if state else 0)}\n"
            "def run(params, seed):\n    return {'x': params['lift'] + params['state']['sum']}\n")
        plan = {"seeds": train_on, **({"from": parent} if parent else {})}
        files = ["fake_sim.py"] + ([f"checkpoints/{parent}.json"] if parent else [])
        body = {**self.spec, "training": plan, "simulator": {"module": "fake_sim", "files": files}}
        (self.root / "rounds" / name).mkdir(exist_ok=True)
        (self.root / "rounds" / name / "round.json").write_text(json.dumps(body))
        return body

    def test_learning_is_saved_and_carried_forward(self):
        self.learner("demo", [10, 11])
        self.register()
        self.cli("run")
        self.assertEqual(self.cli("verify"), 0)
        self.learner("next", [12], parent="demo")
        body = checkpoint.prepare("next", spec.load("next"))
        self.assertEqual(body["state"], {"sum": 33})
        self.assertEqual(body["trained_on"], [10, 11, 12])

    def test_cannot_be_scored_on_training_histories(self):
        with self.assertRaisesRegex(spec.RoundError, "trained on"):
            checkpoint.prepare("demo", self.learner("demo", [4, 10]))

    def test_cannot_be_scored_on_what_a_parent_saw(self):
        self.learner("demo", [10, 11])
        self.register()
        self.cli("run")
        body = self.learner("next", [12], parent="demo")
        with self.assertRaisesRegex(spec.RoundError, "trained on"):
            checkpoint.prepare("next", {**body, "seeds": [11, 50]})

    def test_edited_checkpoint_is_refused(self):
        self.learner("demo", [10])
        self.register()
        self.cli("run")
        path = self.root / "checkpoints/demo.json"
        path.write_text(path.read_text().replace('"trained_on":[10]', '"trained_on":[]'))
        with self.assertRaisesRegex(spec.RoundError, "edited"):
            checkpoint.load("demo")

    def test_missing_private_file_is_its_own_error(self):
        self.spec["simulator"]["files"].append("private/engine.py")
        self.write()
        with self.assertRaises(spec.PrivateFilesMissing):
            self.cli("register")

    def scores(self, **row):
        folder = self.root / "scorecard"
        folder.mkdir(exist_ok=True)
        (folder / "cast.json").write_text(json.dumps({"capabilities": ["Initiative"], "cast": {"Leads": ["Marie"]}}))
        line = {"character": "Marie", "capability": "Initiative", "source": "test", **row}
        (folder / "ledger.jsonl").write_text(json.dumps(line) + "\n")
        return scorecard.read([{"round": "good", "passed": True}, {"round": "bad", "passed": False}])

    def test_high_scores_need_a_passed_round(self):
        self.scores(score=4)
        self.scores(score=6, round="good")
        for row in ({"score": 6}, {"score": 6, "round": "bad"}, {"score": 5}, {"score": 10, "round": "good"}):
            with self.assertRaises(spec.RoundError):
                self.scores(**row)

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


class RepositoryTest(unittest.TestCase):
    def test_every_result_has_a_developers_summary(self):
        for row in cli.log_lines():
            self.assertTrue((spec.ROOT / "rounds" / row["round"] / "developers.md").is_file(), row["round"])

    def test_scorecard_is_valid(self):
        _, now = scorecard.read(cli.log_lines())
        self.assertEqual(len(now), 17 * 12)


class KeptOffersTest(unittest.TestCase):
    @staticmethod
    def offer(yes, came):
        return {"center": 0.5, "yes": yes, "keeps": {"steady": came}}

    def test_marie_remembers_only_offers_she_accepted(self):
        rows = [self.offer(0.0, True), self.offer(1.0, False), self.offer(0.0, False), self.offer(0.0, True)]
        seen = [(kept, missed) for _, kept, missed, _, _ in kept_offers.walk(rows, "steady", [1.0, 0.0, 0.0])]
        self.assertEqual(seen, [(0, 0), (1, 0), (1, 0), (0.8, 1)])

    def test_the_outcome_is_not_visible_beforehand(self):
        came, missed = ([self.offer(0.0, x)] for x in (True, False))
        beta = [1.0, 0.5, -0.5]
        self.assertEqual(next(kept_offers.walk(came, "steady", beta))[1:], next(kept_offers.walk(missed, "steady", beta))[1:])


class HeChangesTest(unittest.TestCase):
    def play(self, answer, **params):
        row = {"center": 0.0, "good": [0.1, 0.1], "test": True}
        rows = [(row, answer, 0.5)] * 40  # 0.5: misses while unreliable, comes once he changes
        state = {"memory": {"steady": [1.0, 0.2, -0.4]}, **{mode: [] for mode in he_changes.round24.MODES}}
        with mock.patch.object(he_changes, "timeline", lambda *_: (rows, 20)):
            return he_changes.run({"state": state, "changes": True, "sees_all": False, "leaps": 0, **params}, 1)

    def test_a_marie_who_never_says_yes_never_updates(self):
        self.assertEqual(self.play(1.0)["final_hope"], 100 * he_changes.hope_of([1.0, 0.2, -0.4], 0, 0))
        self.assertGreater(self.play(1.0, sees_all=True)["final_hope"], 80)

    def test_leaps_count_only_after_the_change(self):
        self.assertAlmostEqual(self.play(1.0, leaps=3)["yes"], 15.0)
        self.assertAlmostEqual(self.play(1.0, leaps=3)["turned_down_though_he_would_come"], 85.0)


class MoreChancesTest(unittest.TestCase):
    def test_chances_replace_her_answer_and_then_stop(self):
        row = {"center": 0.0, "good": [0.2, 0.1]}
        rows = [(row, 1.0, 0.5)] * 10  # she would always say no; he comes only once reliable
        marie, both = more_chances.future(rows, 0, [1.0, 0.0, 0.0], 0.95, 3)
        self.assertAlmostEqual(marie, 10 * (3 * 0.1 - 7 * 0.01))
        self.assertAlmostEqual(both, 10 * (3 * 0.3 - 7 * 0.02))
        self.assertAlmostEqual(more_chances.future(rows, 0, [1.0, 0.0, 0.0], 0.4, 3)[0], 10 * (-3 * 0.3 - 7 * 0.01))


class MemoriesTest(unittest.TestCase):
    def setUp(self):
        memories.original.cache_clear()
        self.addCleanup(memories.original.cache_clear)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name) / "cast608"
        patch = mock.patch.object(memories, "HOME", self.home)
        patch.start()
        self.addCleanup(patch.stop)

    def test_without_the_private_files_it_says_so(self):
        with self.assertRaises(spec.PrivateFilesMissing):
            memories.recall("johnny", 12, 95, "anything")

    def test_changed_files_are_refused_before_any_code_runs(self):
        self.home.mkdir()
        (self.home / "finalize.py").write_text("raise SystemExit('ran')")
        with self.assertRaisesRegex(spec.RoundError, "not the version"):
            memories.original()


class HisWordTest(unittest.TestCase):
    def test_asking_is_believed_only_when_it_means_something(self):
        learned = his_word.learn({
            "changed": {"johnny": 2.0, "marie": 1.0}, "unchanged": {"johnny": 0.5, "marie": -1.0}})
        self.assertEqual(learned["none"], {"asks": {"changed": True, "unchanged": True}, "believed": False})
        self.assertEqual(learned["full"], {"asks": {"changed": True, "unchanged": False}, "believed": True})

    def test_nothing_forces_the_answer(self):
        learned = his_word.learn({
            "changed": {"johnny": -1.0, "marie": 1.0}, "unchanged": {"johnny": -1.0, "marie": 2.0}})
        self.assertFalse(any(learned["none"]["asks"].values()))
        self.assertTrue(learned["full"]["asks"]["unchanged"])


class FreshYearsTest(unittest.TestCase):
    def test_a_dial_reaches_every_module_and_is_put_back(self):
        before = kept_offers.WAITED, more_chances.WAITED, he_changes.round24.engine
        with fresh_years.setting(["wait_costs_marie", -0.6]):
            self.assertEqual({m.WAITED[1] for m in (kept_offers, he_changes, more_chances)}, {-0.6})
            self.assertIs(he_changes.round24.engine, fresh_years.fresh_engine)
        self.assertEqual((kept_offers.WAITED, more_chances.WAITED, he_changes.round24.engine), before)

    def test_training_couples_cannot_come_back_as_fresh_ones(self):
        self.addCleanup(fresh_years.fresh_engine.cache_clear)
        fresh_years.fresh_engine.cache_clear()
        with mock.patch.object(fresh_years, "ORIGINAL", lambda: (None, {41001: {}, 41002: {}}, None)), \
                mock.patch.dict(sys.modules, {"numpy": mock.Mock()}):
            _, rows, _ = fresh_years.fresh_engine()
            self.assertEqual(rows[1041001]["years"], 1)
            with self.assertRaisesRegex(ValueError, "training"):
                rows[1041002]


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
