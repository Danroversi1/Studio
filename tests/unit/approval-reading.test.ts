import assert from "node:assert/strict";
import test from "node:test";
import { approvalDecision, type PersonalApproval } from "../../lib/rehearsal/approval-reading";
import { settlePressure, type ReleaseOpening } from "../../lib/rehearsal/pressure-decision";
import { serviceDecision, type Channels } from "../../lib/rehearsal/service-reading";

const actor = "chair",
  film = "film",
  company = "lab";
const reader = { id: actor, restStress: 0, stress: 60, threshold: 60, restHappiness: 0, happiness: 0 };
const world = { asOf: "2026-04-07", lastOwnRelease: null, forecasts: [], confirmed: [] };
function opening(file: string, day: number): ReleaseOpening {
  const science = "technical",
    safety = "safety";
  return {
    charter: {
      company,
      executive: actor,
      science,
      safety,
      approve: actor,
      stop: safety,
      exception: actor,
      reports: [science, safety].map((person) => ({ person, manager: actor })),
    },
    gate: {
      company,
      file,
      day,
      deadline: day + 1,
      ready: { file, day, by: science },
      slip: { file, day, by: science, recipient: actor, received: day, threatens: true, lostDays: 1 },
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
const inbox = {
  film,
  flexible: flexible.source,
  priorities: [flexible, { ...flexible, source: "delivery", threat: "delay" as const }],
  receipts: [],
};
const open = opening("original", 8);
const decision = serviceDecision(open, reader, world, "test", inbox)!;
const notice = { ...settlePressure(decision, "clear", 12).receipt!, film, company };
const exception = { kind: "exception", route: "personal", open, decision, notice } satisfies PersonalApproval;
const signed = { actor, film, company, file: open.gate.file, day: 8 };
const safety = { file: signed.file, day: 8, by: open.charter.safety, verdict: "clear" as const };
const cleared = { ...open, gate: { ...open.gate, safety } };
const ordinary = {
  kind: "ordinary",
  route: "personal",
  open: cleared,
  signed,
  shipped: { ...signed, approvalDay: 8 },
  notice,
} satisfies PersonalApproval;
const next = opening("second", 26);
const read = (approval?: PersonalApproval, file = next, channels?: Channels) =>
  approvalDecision(file, reader, world, "test", { ...inbox, approval }, {}, channels)!;
const baseline = read();

test("An explicit clear result favors delivery, fades, and actually lowers perceived risk", () => {
  assert.ok(decision.released && !decision.explore);
  const win = read(exception);
  assert.equal(win.inputs.success, 0.05);
  assert.equal(read(exception, opening("second", 40)).inputs.success, 0.025);
  assert.equal(win.inputs.delivery, 0.55);
  assert.equal(win.inputs.harm, 0);
  assert.equal(win.assessment.correction, 0);
  assert.ok(win.perspective.perceived < baseline.perspective.perceived);
  assert.equal(win.perspective.perceived, win.assessment.reinterpreted);
  assert.ok(win.perspective.perceived < win.assessment.calibrated);
  assert.equal(
    win.assessment.change,
    serviceDecision(next, reader, world, "test", { ...inbox, earlier: exception })!.assessment.change,
  );
  assert.deepEqual(read({ ...exception, notice: undefined }), baseline);
  assert.deepEqual(read({ ...exception, route: "board" }), baseline);
  assert.deepEqual(read({ ...exception, decision: { ...decision, released: false } }), baseline);
});

test("Ordinary approval receives half the meaning signal without exception credit", () => {
  const win = read(ordinary);
  assert.equal(win.inputs.success, 0.025);
  assert.ok(win.perspective.perceived < baseline.perspective.perceived);
  for (const condition of ["clear", "defect", "severe"] as const) {
    const receipt = { ...notice, condition };
    const normal = read({ ...ordinary, notice: receipt }),
      forced = read({ ...exception, notice: receipt });
    assert.ok(Math.abs(normal.inputs.harm * 2 - forced.inputs.harm) < 2e-9);
    assert.equal(normal.inputs.success * 2, forced.inputs.success);
    assert.equal(normal.assessment.change, 0);
    assert.equal(normal.assessment.correction, 0);
    assert.equal(normal.inputs.kind, "ordinary");
    assert.deepEqual(normal.assessment.source, { day: 12, condition, file: signed.file });
    if (condition !== "clear") assert.ok(normal.perspective.perceived > baseline.perspective.perceived);
    assert.deepEqual(
      read({ ...ordinary, notice: receipt }, next, { action: true, calibration: true, meaning: false }),
      baseline,
    );
  }
});

test("Only a matching personal signature, shipment and earlier receipt can teach", () => {
  for (const change of [
    { actor: "other" },
    { company: "other" },
    { film: "other" },
    { file: "other" },
    { day: 7 },
  ]) {
    assert.deepEqual(read({ ...ordinary, signed: { ...signed, ...change } }), baseline);
    assert.deepEqual(read({ ...ordinary, shipped: { ...ordinary.shipped, ...change } }), baseline);
    assert.deepEqual(read({ ...ordinary, notice: { ...notice, ...change } }), baseline);
  }
  for (const change of [
    { route: "board" as const },
    { open },
    { open: { ...cleared, gate: { ...cleared.gate, ready: undefined } } },
    { open: { ...cleared, gate: { ...cleared.gate, safety: { ...safety, verdict: "stop" as const } } } },
    { shipped: undefined },
    { notice: undefined },
    { shipped: { ...ordinary.shipped, approvalDay: 7 } },
  ]) {
    assert.deepEqual(read({ ...ordinary, ...change }), baseline);
  }
  const later = { ...ordinary, shipped: { ...ordinary.shipped, day: 9 } };
  assert.deepEqual(read(later), baseline);
  assert.ok(read({ ...later, notice: { ...notice, day: 13 } }).inputs.success > 0);
  for (const review of [opening("second", 11), opening("second", 12), opening("original", 27)]) {
    assert.deepEqual(read(ordinary, review), read(undefined, review));
    assert.deepEqual(read(exception, review), read(undefined, review));
  }
});

test("The normalized internal clock, equal draws and signature rights survive each channel control", () => {
  for (const approval of [ordinary, exception]) {
    for (const gate of [
      next.gate,
      { ...next.gate, deadline: 26 },
      { ...next.gate, deadline: 29 },
      { ...next.gate, safety: { ...safety, file: next.gate.file, day: 26, verdict: "stop" as const } },
    ]) {
      const file = { ...next, gate };
      const original = read(undefined, file);
      for (let index = 0; index < 8; index++) {
        const switches = { action: !!(index & 1), calibration: !!(index & 2), meaning: !!(index & 4) };
        const replay = read(approval, file, switches);
        const { deadline, strain, waiting, delivery, success, harm } = replay.inputs;
        assert.equal(deadline, 1 / (1 + gate.deadline - gate.day));
        assert.equal(waiting, strain * deadline);
        assert.equal(delivery, Math.min(1, waiting + success));
        for (const unit of [deadline, strain, waiting, delivery, success, harm])
          assert.ok(unit >= 0 && unit <= 1);
        assert.equal(replay.draw, original.draw);
        assert.equal(replay.delay, original.delay);
        assert.equal(replay.feasibility, original.feasibility);
        assert.equal(replay.inputs.success > 0, switches.meaning);
        assert.equal(replay.assessment.change !== 0, switches.action && approval.kind === "exception");
        if (gate.safety?.verdict === "stop") assert.equal(replay.released, false);
      }
    }
  }
});
