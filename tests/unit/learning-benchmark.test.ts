import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { enact } from "../../lib/rehearsal/aftermath";
import type { DecisionAudit } from "../../lib/rehearsal/decision";
import type { Lesson } from "../../lib/rehearsal/learning";
import { benchmark, checkCredit, differentEvenings, measure, verdict } from "../../lib/rehearsal/learning-benchmark";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";

const report = benchmark();

test("learning-v1 freezes ten distinct openings and reruns the same 30 days with built-in readings", () => {
  assert.equal(report.fingerprint, "f58f6a1d21f017ee9c835b4fb040407e2ca08decca12b8141895619b245a5493");
  assert.equal(new Set(calendars).size, 10);
  assert.throws(() => learningFixture("2026-01-11"));
  for (const anchor of calendars) {
    const opening = learningFixture(anchor);
    const frozen = structuredClone(opening);
    assert.equal(opening.experience, undefined);
    for (const learning of [true, false]) {
      const audit: DecisionAudit = { decisions: [], lessons: [] };
      const observed = enact(opening, { learning, audit, elapsedDays: 30 });
      assert.deepEqual(observed, enact(frozen, { learning })); // No audit fields or altered picks on Run.
      assert.equal(observed.path.steps.length, 30 * opening.actors.length);
      assert.equal(observed.path.steps.at(-1)?.day, 30);
      assert.ok(observed.path.scenes.some(s => s.perspective?.kind === "research"));
      assert.ok(observed.path.scenes.some(s => s.perspective?.kind === "home"));
      assert.ok(observed.path.scenes.every(s => s.perspective?.sides.every(p => !p.proposal) ?? true));
      assert.ok(audit.decisions.length);
      if (!learning) {
        assert.deepEqual(audit.lessons, []);
        assert.ok(audit.decisions.every(d => !d.choice.lessons.length));
      }
      assert.deepEqual(opening, frozen);
    }
  }
});

test("a logged lesson changes a performed dispatch and both controls restore it without dropping the receipt", () => {
  const seed = learningFixture(calendars[0]);
  function execute(control: Partial<DecisionAudit>, learning = true) {
    const audit: DecisionAudit = { decisions: [], lessons: [], ...control };
    const { path } = enact(structuredClone(seed), { learning, audit });
    return {
      lesson: audit.lessons.find(l => l.actor === "Noor" && l.day === 6),
      dispatch: path.steps.find(s => s.actor === "Noor" && s.day === 9)?.dispatch?.kind,
      receipt: path.steps.find(s => s.actor === "Noor" && s.day === 6)?.labReplies,
    };
  }
  const on = execute({});
  assert.ok(on.receipt?.length && on.lesson?.observation);
  const trace = report.rows[0].traces[0];
  assert.equal(trace.observation, on.lesson.observation);
  assert.equal(trace.creditedRequest, on.lesson.decision);
  assert.equal(trace.deliveredRequest, trace.creditedRequest);
  assert.equal(on.dispatch, "share");
  for (const arm of [execute({}, false), execute({ omitLesson: on.lesson.observation }),
    execute({ ignorePreferencesAt: { actor: "Noor", day: 9 } })]) {
    assert.deepEqual(arm.receipt, on.receipt);
    assert.equal(arm.dispatch, "wait");
  }
  assert.equal(execute({ ignorePreferencesAt: { actor: "Lou", day: 9 } }).dispatch, on.dispatch);
});

test("a moved preference, an unrelated lesson or a changed decision alone cannot pass", () => {
  const noFlip = report.rows[2], seed = learningFixture(calendars[0]);
  seed.relationships!.frames = seed.relationships!.frames.filter(f => f.kind !== "home");
  const noEvening = measure(seed);
  assert.ok(noFlip.exercised > 0 && noFlip.lessons > 0);
  assert.equal(noFlip.flips, 0);
  assert.equal(noFlip.passed, false);
  assert.equal(noEvening.flips, 1);
  assert.deepEqual(noEvening.traces.map(t => [t.actor, t.lessonDay, t.day, t.from, t.to]),
    [["Noor", 6, 9, "wait", "share"]]);
  assert.equal(noEvening.passed, false);
  const quiet = measure({ ...learningFixture(calendars[0]), exposures: [] });
  assert.ok(quiet.homeOn > 0);
  assert.equal(quiet.lessons, 0);
  assert.equal(quiet.passed, false);
});

test("only a later visible home difference restored by both replays counts", () => {
  const off = new Map([[8, ["request"]], [9, ["wait"]], [11, ["delay"]], [12, ["same"]]]);
  const on = new Map([[9, ["offer"]], [10, ["visit"]], [11, ["offer"]], [12, ["same"]]]);
  assert.deepEqual(differentEvenings(on, off, 9, off, off), [10, 11]);
  assert.deepEqual(differentEvenings(on, off, 9, on, off), []);
  assert.deepEqual(differentEvenings(on, off, 9, off, on), []);
  // Positive control from a separate calendar, excluded from the verdict.
  const diagnostic = report.diagnostic[0];
  assert.equal(diagnostic.passed, true);
  assert.deepEqual(diagnostic.changed, [13, 14, 24]); // D24 fails the replay check.
  assert.deepEqual(diagnostic.traces[0].evenings, [13, 14]);
  assert.equal(diagnostic.eveningChanges.find(c => c.day === 13)?.on, null);
  assert.equal(diagnostic.eveningChanges.find(c => c.day === 14)?.off, null);
});

test("wrong credit requires a witnessed alternative, while a capacity transfer remains a warning", () => {
  const requests = ["a", "b"].map((id, i) => ({ id, actor: "one", subject: id, day: i + 1 }));
  const ledger = { requests, deliveries: [{ actor: "one", request: "b", day: 4, observation: "result",
    outcome: "pair", text: "Matched", status: "consistent" as const }] };
  const lesson: Lesson = { actor: "one", decision: "a", decisionDay: 1, observation: "result",
    day: 4, reason: "updated", delta: 0.05 };
  assert.equal(checkCredit(ledger, lesson).wrong, true);
  assert.equal(checkCredit(ledger, { ...lesson, decision: "b", decisionDay: 2 }).wrong, false);
  assert.throws(() => checkCredit(ledger, { ...lesson, decision: "missing" }));
  assert.throws(() => checkCredit(ledger, { ...lesson, actor: "two" }));
  assert.throws(() => checkCredit(ledger, { ...lesson, day: 1 }));
  assert.deepEqual(report.rows[5].traces.map(t => [t.finding, t.from, t.to]),
    [["capacity transfer", "audit", "wait"]]);
});

test("seven different seeds must pass and a diagnostic cannot replace a primary failure", () => {
  const score = (n: number) => verdict(report.rows.map((r, i) => ({ ...r, passed: i < n })));
  assert.deepEqual(score(6), { passing: 6, passed: false });
  assert.deepEqual(score(7), { passing: 7, passed: true });
  assert.throws(() => verdict(report.rows.slice(1)));
  assert.throws(() => verdict([...report.rows.slice(1), report.rows[1]]));
  assert.throws(() => verdict([report.diagnostic[0], ...report.rows.slice(1)]));
  assert.deepEqual(verdict(report.rows), { passing: report.passing, passed: report.passed });
});

test("CLI prints one result per seed, returns the experimental verdict and fails closed on unknown flags", () => {
  const run = (...args: string[]) => spawnSync(process.execPath,
    ["--import", "tsx", "scripts/learning-benchmark.ts", ...args], { encoding: "utf8", timeout: 15000 });
  const cli = run();
  assert.equal(cli.status, report.passed ? 0 : 1, cli.stderr);
  assert.equal(cli.stdout.match(/^2026-\d\d-\d\d.* (?:PASS|FAIL)$/gm)?.length, 10);
  assert.match(cli.stdout, /PRIMARY (PASS|FAIL) \d+\/10/);
  const json = run("--json");
  assert.equal(json.status, cli.status);
  assert.deepEqual(JSON.parse(json.stdout).rows, JSON.parse(JSON.stringify(report.rows)));
  assert.equal(run("--seed=only-the-best").status, 2);
});
