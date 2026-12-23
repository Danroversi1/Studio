import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { enact } from "../../lib/rehearsal/aftermath";
import type { DecisionAudit } from "../../lib/rehearsal/decision";
import { goalBenchmark, margins, measureGoals, scanGoalControl, supportedGap } from "../../lib/rehearsal/goal-benchmark";
import { judge, movementForGoal, objective } from "../../lib/rehearsal/goal-judge";
import { goalPolicy } from "../../lib/rehearsal/goal-policy";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { probe, type Values } from "../../lib/rehearsal/learning";
import type { Seed } from "../../lib/rehearsal/types";

const results = goalBenchmark();

function run(seed: Seed, enabled = true, omitLesson?: string) {
  const goals = goalPolicy(seed, enabled, { omitLesson });
  const audit: DecisionAudit = { goals, lessons: [], decisions: [] };
  const { path } = enact(seed, { audit, learning: enabled });
  return { goals, audit, path };
}

test("same frozen worlds, beats and controls, with no lessons on the seed or the saved path", () => {
  assert.equal(results.fingerprint, "f58f6a1d21f017ee9c835b4fb040407e2ca08decca12b8141895619b245a5493");
  assert.equal(results.required, 7);
  assert.deepEqual(results.rows.map(r => r.seed), calendars);
  for (const calendar of calendars) {
    const seed = learningFixture(calendar), before = structuredClone(seed);
    const off = run(seed, false), on = run(seed);
    assert.deepEqual(seed, before);
    assert.deepEqual(off.path, enact(seed, { learning: false }).path);
    assert.ok(off.goals.credits.every(c => !c.delta));
    assert.ok(off.audit.decisions.every(d => !d.choice.lessons.length));
    assert.deepEqual(on.path.steps.filter(s => s.directorBeats).map(s => [s.day, s.goal?.concern]),
      [[10, "time"], [19, "time"], [28, "time"]]);
    assert.doesNotMatch(JSON.stringify(on.path), /recorded-goals|My peer named|My question was put off/);
    const ledger = new Map<string,number>();
    for (const c of on.goals.credits) {
      const account = c.actor + "/" + c.concern;
      assert.ok(Math.abs(c.delta) <= 0.25);
      ledger.set(account, (ledger.get(account) ?? 0) + Math.abs(c.delta));
    }
    assert.ok([...ledger.values()].every(n => n <= 0.40000001));
    assert.deepEqual([...new Set(on.goals.credits.filter(c => c.delta).map(c => c.actor))].sort(),
      ["Ari", "Lou", "Noor", "Zed"]);
  }
});

test("the recorded judge distinguishes personal aims, uncertain silence, unavailable capacity and unknown aims", () => {
  assert.equal(judge("independent", "audit", "checked").progress, 0.5);
  assert.equal(judge("advice", "audit", "checked").progress, 0);
  for (const act of ["wait", "withhold"] as const) {
    assert.equal(judge("independent", act, "silence").progress, 0);
    assert.equal(judge("independent", act, "discovery").confidence, 0.25);
  }
  for (const act of ["challenge", "share"] as const) {
    assert.equal(judge("independent", act, "silence").confidence, 0.25);
    assert.ok(judge("independent", act, "ask").progress > 0);
  }
  assert.equal(judge("independent", "retest", "declined").confidence, 0);
  assert.equal(judge(objective("A different aim"), "retest", "consistent").progress, 0);
  const refusal = results.rows[5].credits.find(c => c.actor === "Noor" && c.signal === "declined");
  assert.equal(refusal?.delta, 0);
  assert.equal(refusal?.applied, "abstained");
  assert.equal(results.rows[5].traces.length, 0);
  assert.ok(results.rows[4].uncovered.some(c => c.act === "withhold"));
});

test("a linked commitment scales the same consequence and either direction spends the same cap", () => {
  const rating = judge("independent", "share", "ask");
  assert.equal(movementForGoal(70, false, rating, 0).delta, 0.14);
  assert.equal(movementForGoal(70, true, rating, 0).delta, 0.17);
  const seed = learningFixture(calendars[0]);
  const chosen = seed.actors.find(a => a.id === "Noor")!.concerns[0];
  chosen.commitment = "A linked commitment";
  const { goals } = run(seed);
  const linked = goals.credits.find(c => c.actor === "Noor" && c.family === "retest");
  assert.equal(linked?.delta, 0.17);
  assert.doesNotMatch(JSON.stringify(goals.credits), /A linked commitment/);
  assert.equal(movementForGoal(100, true, judge("method", "probe", "test-offered"), 0).delta, 0.25);
  assert.equal(movementForGoal(70, true, judge("date", "plan", "deferred"), 0.38).delta, -0.02);
  assert.equal(movementForGoal(70, true, rating, 0.4).delta, 0);
  assert.throws(() => movementForGoal(50, false, { ...rating, confidence: NaN }, 0));
  assert.throws(() => movementForGoal(50, false, rating, -0.1));
});

test("a real exchange receipt is local to its actor, concern and route and applies the following day", () => {
  const seed = learningFixture(calendars[0]);
  const { goals, path, audit } = run(seed);
  const c = goals.credits.find(c => c.signal === "silence" && c.actor === "Noor")!;
  assert.ok(c && c.delta < 0);
  assert.equal(c.route, "outside");
  const applied = (actor: string, concern: string, day: number, route: "private" | "outside") =>
    goals.lessons(actor, concern, route, day, { wait: 0, verify: 0.5 }).some(l => l.observation === c.observation);
  assert.ok(applied(c.actor, c.concern, c.day + 1, "outside"));
  assert.ok(!applied(c.actor, c.concern, c.day, "outside"));
  assert.ok(!applied(c.actor, c.concern, c.day + 1, "private"));
  assert.ok(!applied("Lou", c.concern, c.day + 1, "outside"));
  assert.ok(!applied(c.actor, "sources", c.day + 1, "outside"));
  const step = path.steps.find(s => s.actor === c.actor && s.day === c.day)!;
  assert.throws(() => goals.exchange(step, audit.decisions, path.steps), /duplicate/);
  assert.throws(() => goals.exchange({ ...step, actor: "Lou" }, audit.decisions, path.steps), /executed/);
  const minus = run(seed, true, c.observation);
  assert.deepEqual(minus.path.steps.find(s => s.actor === c.actor && s.day === c.day)?.observations, step.observations);
  assert.ok(!minus.goals.lessons(c.actor, c.concern, "outside", 30, { verify: 0.5 })
    .some(l => l.observation === c.observation));
});

test("one earned update can overcome an unequal preference on a separate unit probe", () => {
  const { goals } = run(learningFixture(calendars[0]));
  const before = { wait: 0.5, verify: 0.4 };
  const p = { actor: "Noor", situation: "accuracy", day: 9, id: "unit-probe" };
  const lessons = goals.lessons(p.actor, p.situation, "outside", p.day, before);
  const choice = probe(p, "fixed", before, lessons);
  assert.equal(lessons.length, 1);
  assert.equal(choice.explore, false);
  assert.equal(choice.off, "wait");
  assert.equal(choice.on, "verify");
  const tied = { wait: 0.5, verify: 0.5 };
  const strict = (raw: Values = before, off = before, on = choice.after, ranked = choice.after) =>
    margins(raw, off, on, ranked, "wait", "verify").strict;
  assert.ok(strict());
  assert.ok(!strict(tied));
  assert.ok(!strict(before, tied));
  assert.ok(!strict(before, before, tied));
  assert.ok(!strict(before, before, choice.after, tied));
  assert.ok(!strict({ ...before, conceal: before.wait }));
});

test("milestones and changed evening dates cannot replace a strict, replay-linked action reversal", () => {
  for (const row of results.rows) {
    assert.deepEqual(row.initiative?.dates, [4]);
    assert.equal(row.initiative?.offerOn, 10);
    assert.equal(row.initiative?.offerOff, 4);
    assert.equal(row.initiative?.timing, "later");
    assert.equal(row.initiative?.gap, 0);
    assert.ok(!row.original && !row.passed);
  }
  const flips = results.rows.flatMap(r => r.traces);
  assert.equal(flips.length, 5);
  assert.ok(flips.every(t => t.later.outcome === "helped" && !t.gap.strict && t.gap.prior === 0 && !t.evenings.length));
  assert.ok(flips.every(t => t.later.on?.partner === "Ari" && t.later.off === null));
  assert.equal(results.passing, 0);
  assert.deepEqual(results.rows.filter(r => r.candidates.length).map(r => r.seed), [calendars[8]]);
  const blind = results.rows[0].silentChecks.find(c => c.actor === "Noor");
  assert.equal(blind?.reader, "Ari");
  assert.equal(blind?.checkedFrom, 12);
  assert.equal(blind?.silenceDay, 12);
  assert.equal(blind?.changedExchange, false);
});

test("one initiative per seed is counted even when the same causal sequence repeats across calendars", () => {
  assert.equal(results.initiativePassing, 10);
  assert.equal(results.initiativeStrict, 0);
  assert.equal(results.initiativePatterns, 1);
  for (const r of results.rows) {
    assert.equal(r.initiativePassed, true);
    assert.equal(r.initiativeStrict, false);
    assert.deepEqual(r.initiatives, [r.initiative]);
    const c = r.credits.find(c => c.observation === r.initiative?.observation);
    assert.equal(c?.route, "meeting");
    assert.equal(c?.actor, "Ari");
    assert.equal(c?.signal, "deferred");
    assert.equal(c?.day, 1);
    assert.equal(r.initiative?.day, 4);
    assert.ok(!r.original && !r.passed);
  }
});

test("a separate unit example can reverse an initiative gap without affecting the exchange gate", () => {
  const seed = learningFixture(calendars[0]);
  seed.actors.find(a => a.id === "Ari")!.concerns.find(c => c.id === "edition")!.intensity -= 1;
  const row = measureGoals(seed);
  assert.equal(row.initiative?.gap, 1);
  assert.equal(row.initiativeStrict, true);
  assert.equal(row.initiativePassed, true);
  assert.equal(row.passed, false);
  seed.relationships!.frames = seed.relationships!.frames.filter(f => f.kind !== "home");
  assert.equal(measureGoals(seed).initiativePassed, false);
});

test("control scan reads no judgments and filters prior evidence, holds and sole concerns", () => {
  const seed = learningFixture(calendars[0]);
  const original = structuredClone(seed);
  const scan = scanGoalControl(seed);
  assert.deepEqual(seed, original);
  assert.ok(scan.grossInitiative.some(p => p.day === 1));
  assert.ok(scan.initiative.every(p => p.actor === "Ari" && p.day > 1 && ![10,19,28].includes(p.day)));
  assert.ok(!scan.grossInitiative.some(p => p.actor === "Zed"));
  assert.equal(scan.initiative.find(p => p.day === 4)?.raw, 0);
  assert.ok(scan.exchange.some(m => m.actor === "Noor" && m.day === 9));
  assert.ok(run(seed, false).goals.credits.every(c => c.applied === "off" && !c.delta && !c.progress && !c.confidence));
  seed.intentPolicy!.moves.push({ actor: "Ari", concern: "time", tactic: "pause" });
  assert.equal(scanGoalControl(seed).initiative.length, 0);
});

test("a close runner-up without evidence does not hide a wider supported gap, tie or contextual reversal", () => {
  const ranked = { a: 1, b: 0.875, c: 0.5 };
  const context = { ...ranked, c: 0.625 };
  const c = new Set(["c"]);
  assert.deepEqual(supportedGap(ranked, context, "a", c), { raw: 0.5, effective: 0.375 });
  assert.deepEqual(supportedGap(ranked, context, "a", new Set(["a"])), { raw: 0.125, effective: 0.125 });
  assert.equal(supportedGap({ ...ranked, b: 1 }, context, "a", c)?.raw, 0);
  assert.equal(supportedGap({ ...ranked, b: 1.125 }, context, "a", c)?.raw, -0.125);
  assert.equal(supportedGap(ranked, context, "a", new Set()), undefined);
  assert.equal(supportedGap({ a: 1 }, { a: 1 }, "a", new Set(["a"])), undefined);
});

test("CLI emits ten rows, reasoned JSON and the experimental exit status", () => {
  const call = (...args: string[]) => spawnSync(process.execPath, ["--import", "tsx", "scripts/goal-benchmark.ts", ...args],
    { encoding: "utf8", timeout: 20000 });
  const table = call();
  assert.equal(table.status, results.passed ? 0 : 1, table.stderr);
  assert.equal(table.stdout.match(/^2026-01-\d\d .* (?:PASS|FAIL)$/gm)?.length, 10);
  assert.equal(table.stdout.match(/PASS\(tie\)/g)?.length, 10);
  assert.match(table.stdout, /Initiative 10\/10 .* strict gaps 0\/10 .* distinct initiative traces 1/);
  const json = call("--json");
  assert.equal(json.status, table.status);
  assert.deepEqual(JSON.parse(json.stdout), JSON.parse(JSON.stringify(results)));
  assert.equal(call("--remove-deadlines").status, 2);
});
