import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { enact } from "../../lib/rehearsal/aftermath";
import type { DecisionAudit } from "../../lib/rehearsal/decision";
import { goalBenchmark, margins } from "../../lib/rehearsal/goal-benchmark";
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

test("CLI emits ten rows, reasoned JSON and the experimental exit status", () => {
  const call = (...args: string[]) => spawnSync(process.execPath, ["--import", "tsx", "scripts/goal-benchmark.ts", ...args],
    { encoding: "utf8", timeout: 20000 });
  const table = call();
  assert.equal(table.status, results.passed ? 0 : 1, table.stderr);
  assert.equal(table.stdout.match(/^2026-01-\d\d .* (?:PASS|FAIL)$/gm)?.length, 10);
  const json = call("--json");
  assert.equal(json.status, table.status);
  assert.deepEqual(JSON.parse(json.stdout), JSON.parse(JSON.stringify(results)));
  assert.equal(call("--remove-deadlines").status, 2);
});
