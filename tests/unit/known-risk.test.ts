import assert from "node:assert/strict";
import test from "node:test";
import { knownRisk, type RiskReceipt, type RiskScope } from "../../lib/rehearsal/known-risk";

const scope: RiskScope = {
  film: "test",
  actor: "lead",
  safetyOfficer: "assessor",
  gate: { company: "studio", file: "version-a", day: 12 },
};
const report: RiskReceipt = {
  film: scope.film,
  company: scope.gate.company,
  actor: scope.actor,
  file: scope.gate.file,
  source: "audit",
  by: scope.safetyOfficer,
  version: 1,
  kind: "report",
  issued: 6,
  received: 7,
  signal: "warning",
};
const finding: RiskReceipt = { ...report, source: "second-test", by: "outside", kind: "finding" };
const incident: RiskReceipt = { ...report, source: "prior-loss", by: "operations", kind: "incident" };
const correction: RiskReceipt = { ...report, issued: 9, received: 10, version: 2, signal: "reassurance" };
const signed = (verdict: "clear" | "stop"): RiskScope => ({
  ...scope,
  gate: { ...scope.gate, safety: { by: scope.safetyOfficer, file: scope.gate.file, day: 12, verdict } },
});

test("Pending clearance carries uncertainty. Delivered warning, independent corroboration and prior harm add separate evidence", () => {
  const open = knownRisk(scope, []);
  assert.deepEqual([open.gate, open.risk, open.trace], ["pending", 0.5, []]);
  assert.equal(knownRisk(scope, [report]).risk, 0.65);
  assert.equal(knownRisk(scope, [report, finding]).risk, 0.85);
  assert.equal(knownRisk(scope, [report, finding, incident]).risk, 0.95);
  assert.equal(knownRisk(scope, [correction]).risk, 0.35);
  const mixed = knownRisk(scope, [report, { ...finding, signal: "reassurance" }, incident]);
  assert.equal(mixed.risk, 0.55);
  assert.deepEqual(
    mixed.trace.map((v) => [v.source, v.contribution]),
    [
      ["audit", 0.15],
      ["prior-loss", 0.1],
      ["second-test", -0.2],
    ],
  );
});

test("Only the scoped reader's earlier inbox matters, even when other records contradict it", () => {
  const original = knownRisk(scope, [report]);
  const rows = [
    { ...report, hiddenLoss: "unknown", actualCondition: "severe" },
    ...[
      { actor: "outside" },
      { file: "version-b" },
      { company: "elsewhere" },
      { film: "other" },
      { received: 12 },
      { received: 13 },
    ].map((patch) => ({ ...report, ...patch, signal: "reassurance" as const })),
  ];
  assert.deepEqual(knownRisk(scope, rows), original);
  assert.deepEqual(knownRisk(scope, [{ ...report, received: 12 }]), knownRisk(scope, []));
});

test("A correction or withdrawal takes effect after delivery. Late copies cannot overwrite newer versions", () => {
  const history = [
    { ...report, received: 11 },
    correction,
    report,
    { ...correction, version: 3, received: 12, issued: 11, signal: "withdrawn" as const },
  ];
  const saved = structuredClone(history);
  const read = (day: number) => knownRisk({ ...scope, gate: { ...scope.gate, day } }, history);
  assert.equal(read(10).risk, 0.65);
  assert.equal(read(11).risk, 0.35);
  assert.deepEqual(read(12), knownRisk(scope, [correction]));
  assert.equal(read(13).risk, 0.5);
  assert.equal(read(13).trace[0].contribution, 0);
  assert.deepEqual(
    read(13),
    knownRisk({ ...scope, gate: { ...scope.gate, day: 13 } }, [...history].reverse()),
  );
  assert.deepEqual(history, saved);
});

test("Repeated evidence has one vote. Distinct reports share one channel budget and contradictory versions are refused", () => {
  assert.deepEqual(
    knownRisk(scope, [report, report, { ...report, received: 8 }]),
    knownRisk(scope, [report]),
  );
  const reports = Array.from({ length: 20 }, (_, i) => ({ ...report, source: String(i) }));
  assert.equal(knownRisk(scope, reports).risk, 0.65);
  assert.equal(
    knownRisk(scope, [report, { ...report, source: "separate", signal: "reassurance" }]).risk,
    0.5,
  );
  for (const edit of [
    { ...report, signal: "reassurance" as const },
    { ...report, issued: 5 },
    { ...report, version: 2, issued: 4 },
    { ...incident, source: report.source },
  ]) {
    assert.throws(() => knownRisk(scope, [report, edit]), /Conflicting/);
  }
});

test("Safety status requires a matching dated signature. Scoring bounds never change that status", () => {
  assert.equal(knownRisk(signed("clear"), []).risk, 0.1);
  assert.equal(knownRisk(signed("stop"), []).risk, 0.9);
  const stopped = knownRisk(signed("stop"), [report, finding]);
  assert.equal(stopped.risk, 1);
  assert.equal(stopped.adjustment, -0.25);
  const opposed = knownRisk(signed("stop"), [correction]);
  assert.equal(opposed.gate, "stop");
  assert.equal(opposed.risk, 0.75);
  const clear = knownRisk(signed("clear"), [correction]);
  assert.equal(clear.risk, 0);
  assert.equal(clear.adjustment, 0.05);
  for (const patch of [{ day: 13 }, { file: "other" }, { by: "lead" }]) {
    const g = signed("clear").gate;
    assert.throws(
      () => knownRisk({ ...scope, gate: { ...g, safety: { ...g.safety!, ...patch } } }, []),
      /signature/,
    );
  }
});
test("Invalid authority, chronology and unbound identity cannot establish a safety claim", () => {
  for (const bad of [
    { ...report, by: "lead" },
    { ...report, source: " " },
    { ...report, version: 0 },
    { ...report, issued: 8 },
    { ...report, received: 0 },
    { ...finding, by: scope.safetyOfficer },
    { ...finding, by: scope.actor },
    { ...incident, by: scope.actor },
    { ...incident, signal: "reassurance" as const },
  ])
    assert.throws(() => knownRisk(scope, [bad]), /receipt/);
  assert.throws(() => knownRisk({ ...scope, film: "" }, []), /scope/);
});
