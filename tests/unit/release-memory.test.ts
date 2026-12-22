import assert from "node:assert/strict";
import test from "node:test";
import { learnFromRelease, recallRisk, reconsider, weighEvidence } from "../../lib/rehearsal/release-memory";
import type { RiskReceipt } from "../../lib/rehearsal/known-risk";
import { settlePressure, type ReleaseOpening } from "../../lib/rehearsal/pressure-decision";

const actor = "executive",
  company = "lab",
  film = "film",
  file = "packet",
  day = 8;
const scope = { film, actor, file, company };
const open: ReleaseOpening = {
  charter: {
    company,
    executive: actor,
    science: "science",
    safety: "safety",
    stop: "safety",
    approve: actor,
    exception: actor,
    reports: ["safety", "science"].map((person) => ({ person, manager: actor })),
  },
  gate: {
    company,
    file,
    day,
    deadline: 9,
    ready: { by: "science", day, file },
    slip: { by: "science", day, file, received: day, recipient: actor, threatens: true, lostDays: 1 },
  },
  balance: { runwayDays: 90, reputation: 90 },
  aims: {
    competition: 85,
    control: 75,
    evidence: 70,
    service: 65,
    prior: { escalate: 0.75, confront: 0, verify: 0.2 },
  },
};
const reader = { id: actor, restStress: 0, restHappiness: 0, threshold: 60, stress: 60, happiness: 0 };
const world = { asOf: "2026-04-07", lastOwnRelease: null, forecasts: [], confirmed: [] };
const report: RiskReceipt = {
  ...scope,
  kind: "report",
  by: "safety",
  issued: 5,
  received: 6,
  signal: "reassurance",
  source: "memo",
  version: 1,
};
const inbox = {
  film,
  priorities: [{ film, actor, source: "speed", day: 1, weight: 75, threat: "delay" as const }],
  receipts: [report],
};
const order = reconsider(open, reader, world, "test", inbox)!;
const notice = { ...settlePressure(order, "severe", 12).receipt!, film, company };
const memory = learnFromRelease(open, order, notice, 13)!.memory!;
const future = { ...scope, file: "next" };

test("Pending status is weaker than a warning. A completed independent finding keeps its weight", () => {
  const r = { film, actor, gate: open.gate, safetyOfficer: "safety" };
  const result = weighEvidence(r, [
    report,
    report,
    { ...report, source: "foreign", actor: "other" },
    { ...report, source: "late", received: 8 },
  ]);
  assert.equal(result.risk, 0.425);
  assert.equal(result.trace.length, 1);
  assert.equal(result.trace[0].contribution, -0.075);
  assert.equal(weighEvidence(r, [report], true).risk, 0.35);
  assert.equal(weighEvidence(r, [{ ...report, signal: "warning" }]).risk, 0.65);
  assert.equal(
    weighEvidence(r, [report, { ...report, version: 2, signal: "withdrawn", received: 7 }]).risk,
    0.5,
  );
  assert.equal(weighEvidence(r, [{ ...report, by: "test", kind: "finding" }]).risk, 0.3);
  const gate = { ...open.gate, safety: { by: "safety", file, day, verdict: "stop" as const } };
  assert.equal(weighEvidence({ ...r, gate }, [report]).risk, 0.75);
  assert.equal(reconsider({ ...open, gate }, reader, world, "test", inbox)!.feasibility, false);
});
test("Only delivered results of the executive's own exception can calibrate a future file", () => {
  assert.ok(order.released);
  assert.equal(memory.correction, 0.28);
  for (const change of [
    { actor: "other" },
    { file: "other" },
    { film: "other" },
    { company: "other" },
    { day: 13 },
  ]) {
    assert.equal(learnFromRelease(open, order, { ...notice, ...change }, 14), undefined);
  }
  assert.equal(learnFromRelease(open, order, undefined, 13), undefined);
  assert.equal(learnFromRelease(open, order, notice, 12), undefined);
  assert.equal(learnFromRelease(open, { ...order, released: false }, notice, 13), undefined);
  assert.equal(learnFromRelease(open, order, { ...notice, condition: "clear" }, 13)?.memory, undefined);
  const calm = reconsider(open, { ...reader, stress: 0 }, world, "test", inbox)!;
  assert.ok(learnFromRelease(open, calm, notice, 13)?.action);
  assert.equal(learnFromRelease(open, calm, notice, 13)?.memory, undefined);
  const half = reconsider(open, { ...reader, stress: 30 }, world, "test", inbox)!;
  assert.equal(learnFromRelease(open, half, notice, 13)?.memory?.correction, 0.14);
});
test("Defects leave a smaller, shorter memory. A defining event never reverses a discount", () => {
  const defect = learnFromRelease(open, order, { ...notice, condition: "defect" }, 13)!.memory!;
  assert.equal(defect.correction, 0.046666667);
  assert.equal(recallRisk(future, 26, [defect]).correction, 0.023333334);
  for (const age of [90, 120, 180] as const)
    assert.equal(recallRisk(future, 12 + age, [memory], age).correction, 0.14);
  assert.equal(recallRisk(future, 132, [memory]).correction, 0.14);
  assert.equal(recallRisk(future, 14, [memory, { ...memory, file: "two", received: 13 }]).correction, 0.35);
  assert.equal(recallRisk(future, 13, [memory, { ...defect, file: "two" }]).trace[1].applied, 0);
  const small = { ...memory, correction: 0.1 };
  const mixed = recallRisk(future, 13, [{ ...defect, file: "two" }, small, { ...defect, file: "third" }]);
  assert.deepEqual(
    mixed.trace.map((row) => row.applied),
    [0.1, 0.046666667, 0],
  );
  assert.throws(() => recallRisk(future, 18, [memory, memory]));
  assert.throws(() => recallRisk(future, 18, [{ ...memory, correction: 0.3 }]));
});
test("Calibration never crosses a film, company, observer, current issue or its own receipt day", () => {
  const other = [
    { ...memory, actor: "somebody" },
    { ...memory, film: "elsewhere" },
    { ...memory, company: "elsewhere" },
    { ...memory, file: future.file },
  ];
  assert.deepEqual(recallRisk(future, 18, other), { correction: 0, trace: [] });
  assert.equal(recallRisk(future, 12, [memory]).correction, 0);
  assert.equal(recallRisk(future, 18, [...other, memory]).trace.length, 1);
});
