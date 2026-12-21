import assert from "node:assert/strict";
import test from "node:test";
import { serviceDecision } from "../../lib/rehearsal/service-reading";
import { settlePressure, type ReleaseOpening } from "../../lib/rehearsal/pressure-decision";

type Inbox = Parameters<typeof serviceDecision>[4];
const film = "film",
  actor = "chair",
  company = "lab";
const reader = { id: actor, restStress: 0, stress: 60, threshold: 60, happiness: 0, restHappiness: 0 };
const world = { asOf: "2026-04-07", lastOwnRelease: null, forecasts: [], confirmed: [] };
function opening(file: string, day: number): ReleaseOpening {
  const by = "technical";
  return {
    charter: {
      company,
      executive: actor,
      science: by,
      safety: "safety",
      approve: actor,
      exception: actor,
      stop: "safety",
      reports: [by, "safety"].map((person) => ({ person, manager: actor })),
    },
    gate: {
      company,
      file,
      day,
      deadline: day + 1,
      ready: { by, day, file },
      slip: { by, file, day, received: day, recipient: actor, threatens: true, lostDays: 1 },
    },
    balance: { runwayDays: 90, reputation: 90 },
    aims: {
      competition: 90,
      service: 90,
      control: 75,
      evidence: 70,
      prior: { escalate: 0.75, confront: 0, verify: 0.2 },
    },
  };
}
const flexible = { film, actor, source: "access", day: 1, weight: 90, threat: "unmapped" as const };
const quick = { ...flexible, source: "delivery", threat: "delay" as const };
const inbox: Inbox = { film, priorities: [quick, flexible], flexible: flexible.source, receipts: [] };
const open = opening("original", 8);
const decision = serviceDecision(open, reader, world, "test", inbox)!;
const notice = { ...settlePressure(decision, "severe", 12).receipt!, film, company };
const earlier = { open, decision, notice };
const next = opening("next", 26);
const again = (prior: Inbox["earlier"], file = next) =>
  serviceDecision(file, reader, world, "test", { ...inbox, earlier: prior })!;

test("Only an earlier personal receipt on an authorized exception can change the next file", () => {
  assert.ok(decision.released && !decision.explore);
  const base = again(undefined);
  for (const change of [
    { film: "other" },
    { company: "other" },
    { actor: "other" },
    { file: "other" },
    { day: 11 },
  ]) {
    assert.deepEqual(again({ ...earlier, notice: { ...notice, ...change } }), base);
    assert.deepEqual(again({ ...earlier, decision: { ...decision, ...change } }), base);
  }
  assert.deepEqual(again({ ...earlier, notice: undefined }), base);
  assert.deepEqual(again({ ...earlier, decision: { ...decision, released: false } }), base);
  for (const file of [opening("next", 12), opening("next", 11), opening("original", 30)]) {
    assert.deepEqual(again(earlier, file), again(undefined, file));
  }
  const denied = { ...open, charter: { ...open.charter, exception: null } };
  assert.deepEqual(again({ ...earlier, open: denied }), base);
  const stop = { file: next.gate.file, day: 26, by: "safety", verdict: "stop" as const };
  const blocked = again(earlier, { ...next, gate: { ...next.gate, safety: stop } });
  assert.equal(blocked.feasibility, false);
  assert.equal(blocked.released, false);
  assert.equal(blocked.scores.escalate, undefined);
});

test("The same tied weights can change meaning and return as a personal memory fades", () => {
  const hot = again(undefined),
    burned = again(earlier);
  assert.equal(hot.assessment.focus.threat, "delay");
  assert.equal(burned.assessment.focus.threat, "action");
  assert.deepEqual(burned.assessment.focus.sources, hot.assessment.focus.sources);
  assert.equal(burned.assessment.focus.weight, hot.assessment.focus.weight);
  assert.deepEqual(burned.assessment.source, { file: "original", day: 12, condition: "severe" });
  assert.ok(burned.perspective.perceived > burned.perspective.risk);
  assert.ok(hot.perspective.perceived < hot.perspective.risk);
  const late = again(earlier, opening("next", 132));
  assert.equal(late.assessment.focus.pull, 0.4);
  assert.equal(late.assessment.focus.threat, "delay");
  const defect = again({ ...earlier, notice: { ...notice, condition: "defect" } });
  assert.ok(defect.assessment.focus.pull > 0 && defect.assessment.focus.pull < late.assessment.focus.pull);
  assert.equal(defect.assessment.focus.threat, "delay");
  assert.equal(again({ ...earlier, notice: { ...notice, condition: "clear" } }).assessment.focus.pull, 0);
  const calm = serviceDecision(next, { ...reader, stress: 0 }, world, "test", inbox)!;
  assert.equal(calm.assessment.focus.threat, "neutral");
  assert.equal(calm.perspective.perceived, calm.perspective.risk);
});

test("A fixed, retired, unrelated or ambiguous priority cannot be repurposed", () => {
  const rank = (changes: Inbox["priorities"]) =>
    serviceDecision(next, reader, world, "test", {
      ...inbox,
      earlier,
      priorities: [...inbox.priorities, ...changes],
    })!.assessment.focus;
  const urgent = { ...quick, source: "deadline", weight: 95 };
  assert.equal(rank([urgent]).threat, "delay");
  assert.equal(rank([urgent]).active, false);
  assert.equal(rank([{ ...flexible, day: 2, weight: 0 }]).active, false);
  assert.equal(rank([{ ...flexible, day: 2, threat: "delay" }]).active, false);
  assert.equal(rank([{ ...flexible, source: "other" }]).threat, "neutral");
  assert.equal(rank([{ ...quick, source: "care", threat: "action" }]).threat, "neutral");
  assert.deepEqual(
    rank([
      { ...urgent, actor: "other" },
      { ...urgent, film: "other" },
      { ...urgent, day: 26 },
    ]),
    rank([]),
  );
});

test("Rival expectations price waiting but cannot change the meaning or the risk reading", () => {
  const quote = {
    source: "tape",
    event: "other",
    relevance: 1,
    date: "2026-04-07",
    deadline: "2026-04-15",
    probability: 0.8,
    drift: 0.1,
  };
  const busy = serviceDecision(next, reader, { ...world, forecasts: [quote] }, "test", {
    ...inbox,
    earlier,
  })!;
  const quiet = again(earlier);
  assert.ok(busy.delay > quiet.delay);
  assert.deepEqual(busy.assessment, quiet.assessment);
  assert.deepEqual(busy.perspective, quiet.perspective);
  assert.equal(busy.scores.escalate, quiet.scores.escalate);
});

test("Eight matched arms isolate three channels and never count the same risk correction twice", () => {
  const base = again(undefined);
  const arms = Array.from({ length: 8 }, (_, i) =>
    serviceDecision(
      next,
      reader,
      world,
      "test",
      { ...inbox, earlier },
      {},
      { action: !!(i & 1), calibration: !!(i & 2), meaning: !!(i & 4) },
    )!,
  );
  assert.deepEqual(arms[0], base);
  assert.ok(arms[1].assessment.change < 0);
  assert.ok(arms[2].assessment.correction > 0);
  assert.ok(arms[4].assessment.focus.pull > 0);
  for (const [i, a] of arms.entries()) {
    assert.equal(a.draw, base.draw);
    assert.deepEqual(a.assessment.evidence, base.assessment.evidence);
    assert.equal(a.assessment.change, arms[i & 1].assessment.change);
    assert.equal(a.assessment.correction, arms[i & 2].assessment.correction);
    assert.deepEqual(a.assessment.focus, arms[i & 4].assessment.focus);
    assert.equal(
      a.perspective.perceived,
      Math.max(arms[i & 2].perspective.perceived, arms[i & 4].perspective.perceived),
    );
  }
});
