import assert from "node:assert/strict";
import test from "node:test";
import {
  evidenceDecision,
  readThreat,
  experience,
  type ConcernSignal,
} from "../../lib/rehearsal/evidence-decision";
import { settlePressure, type ReleaseOpening } from "../../lib/rehearsal/pressure-decision";
import type { RiskReceipt } from "../../lib/rehearsal/known-risk";

const open: ReleaseOpening = {
  charter: {
    company: "lab",
    executive: "e",
    science: "s",
    safety: "a",
    reports: [
      { person: "s", manager: "e" },
      { person: "a", manager: "e" },
    ],
    approve: "e",
    stop: "a",
    exception: "e",
  },
  gate: {
    company: "lab",
    file: "review",
    day: 12,
    deadline: 14,
    slip: { by: "s", day: 10, file: "review", received: 11, recipient: "e", threatens: true, lostDays: 1 },
    ready: { by: "s", file: "review", day: 11 },
  },
  balance: { runwayDays: 95, reputation: 80 },
  aims: {
    prior: { verify: 0.1, confront: 0.13, escalate: 0.6 },
    service: 85,
    competition: 85,
    control: 80,
    evidence: 90,
  },
};
const reader = { id: "e", stress: 70, happiness: 0, restStress: 10, threshold: 70, restHappiness: 0 };
const world = {
  asOf: "2026-07-12",
  lastOwnRelease: null,
  confirmed: [],
  forecasts: [
    {
      event: "race",
      date: "2026-07-11",
      deadline: "2026-07-20",
      probability: 0.7,
      drift: 0.09,
      source: "wire",
      relevance: 0.8,
    },
  ],
};
const interest: ConcernSignal = {
  film: "f",
  actor: "e",
  company: "lab",
  day: 1,
  source: "priority",
  focus: "competition",
  intensity: 70,
};
const warning: RiskReceipt = {
  film: "f",
  actor: "e",
  company: "lab",
  file: "review",
  source: "test",
  issued: 8,
  received: 10,
  by: "a",
  kind: "report",
  signal: "warning",
  version: 1,
};
const book = { film: "f", receipts: [warning], concerns: [interest] };
const pick = (settings = {}) => evidenceDecision(open, reader, world, "held", book, settings)!;
test("Only deferral is priced by urgency. Changing stress changes only risk", () => {
  const a = pick(),
    b = pick({ pressure: false }),
    neutral = pick({ bias: false });
  assert.deepEqual(a.reading, b.reading);
  assert.equal(a.scores.escalate, b.scores.escalate);
  assert.ok(a.scores.verify! < b.scores.verify! && a.scores.confront! < b.scores.confront!);
  assert.equal(a.scores.confront, neutral.scores.confront);
  assert.equal(a.draw, b.draw);
  assert.equal(neutral.draw, a.draw);
  assert.ok(a.reading.perceived < neutral.reading.perceived);
  assert.equal(neutral.reading.perceived, 0.65);
});
test("Two people with different active worries read the same warning differently, without sharing power", () => {
  const safety: ConcernSignal = { ...interest, source: "hazard", focus: "safety" };
  const lens = (concerns: ConcernSignal[]) => readThreat(open, reader, { ...book, concerns });
  assert.equal(lens([safety]).perceived, 0.7725);
  assert.equal(lens([interest]).perceived, 0.4225);
  for (const list of [
    [],
    [interest, safety],
    [interest, { ...interest, day: 11, intensity: 0 }],
    [{ ...interest, actor: "other" }],
    [{ ...interest, day: 12 }],
  ]) {
    assert.equal(lens(list).perceived, 0.65);
  }
  const observer = { ...reader, id: "observer" };
  const copied = {
    ...book,
    receipts: [{ ...warning, actor: observer.id }],
    concerns: [{ ...safety, actor: observer.id }],
  };
  assert.equal(readThreat(open, observer, copied).perceived, 0.7725);
  assert.throws(() => evidenceDecision(open, observer, world, "held", copied));
  assert.equal(pick({ strength: 1 }).reading.perceived, 0.195);
  assert.equal(pick({ strength: 1, floor: 0.8 }).reading.perceived, 0.52);
  assert.throws(() => pick({ floor: -1 }));
});
test("Delivered evidence moves perceived harm independently of forecasts or hidden outcomes", () => {
  const a = pick();
  const blank = evidenceDecision(open, reader, world, "held", { ...book, receipts: [] })!;
  assert.ok(a.reading.perceived > blank.reading.perceived);
  assert.deepEqual(a.signal, blank.signal);
  const late = { ...book, receipts: [{ ...warning, received: 12 }] };
  assert.deepEqual(evidenceDecision(open, reader, world, "held", late), blank);
  const blocked = evidenceDecision(
    { ...open, gate: { ...open.gate, safety: { by: "a", day: 12, file: "review", verdict: "stop" } } },
    reader,
    world,
    "held",
    book,
  )!;
  assert.equal(blocked.released, false);
  assert.equal(blocked.reading.evidence.gate, "stop");
});
test("A severe personal receipt reduces future discounting independently of the action prior", () => {
  const order = pick();
  assert.equal(order.released, true);
  const notice = { ...settlePressure(order, "severe", 16).receipt!, film: "f", company: "lab" };
  const prior = experience(open, order, notice, 17)!;
  const lesson = prior.calibration!;
  assert.equal(lesson.delta, -0.0462);
  assert.equal(experience(open, order, notice, 16), undefined);
  assert.equal(experience(open, order, undefined, 17), undefined);
  for (const change of [
    { film: "elsewhere" },
    { actor: "someone" },
    { file: "foreign" },
    { company: "another" },
    { day: 15 },
  ]) {
    assert.equal(experience(open, order, { ...notice, ...change }, 17), undefined);
  }
  for (const condition of ["clear", "defect"] as const)
    assert.equal(experience(open, order, { ...notice, condition }, 17)?.calibration, undefined);
  assert.equal(experience(open, pick({ bias: false }), notice, 17)?.calibration, undefined);
  const assess = (day: number, copies = 1) =>
    readThreat({ ...open, gate: { ...open.gate, day, file: "later" } }, reader, {
      ...book,
      memory: Array(copies).fill(lesson),
    });
  assert.equal(assess(16).correction, 0);
  assert.equal(assess(30).correction, 0.0231);
  assert.ok(assess(17).perceived > assess(16).perceived);
  assert.throws(() => assess(17, 2));
  assert.equal(readThreat(open, reader, { ...book, memory: [lesson] }).correction, 0);
});
