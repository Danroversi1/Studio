import { test } from "node:test";
import assert from "node:assert/strict";
import {
  pressureDecision,
  settlePressure,
  type ReleaseOpening,
  type RiskSettings,
} from "../../lib/rehearsal/pressure-decision";
import type { PressureInput } from "../../lib/rehearsal/launch-pressure";
const setup: ReleaseOpening = {
  charter: {
    company: "org",
    executive: "chair",
    science: "lab",
    safety: "audit",
    reports: [
      { person: "lab", manager: "chair" },
      { person: "audit", manager: "chair" },
    ],
    approve: "chair",
    stop: "audit",
    exception: "chair",
  },
  gate: {
    company: "org",
    file: "next",
    day: 20,
    deadline: 21,
    slip: {
      by: "lab",
      file: "next",
      day: 19,
      received: 20,
      recipient: "chair",
      lostDays: 1,
      threatens: true,
    },
    ready: { by: "lab", day: 19, file: "next" },
  },
  balance: { runwayDays: 30, reputation: 60 },
  aims: {
    competition: 70,
    service: 95,
    evidence: 85,
    control: 70,
    prior: { escalate: 0.15, verify: 0.12, confront: 0.17 },
  },
};
const person = { id: "chair", stress: 20, happiness: 0, restStress: 20, restHappiness: 0, threshold: 60 };
const world: PressureInput = {
  asOf: "2026-07-20",
  lastOwnRelease: null,
  confirmed: [
    { event: "model", lab: "a", product: "release", region: "EU", date: "2026-07-17", day: 18, relevance: 1 },
  ],
  forecasts: [
    {
      source: "feed",
      event: "next",
      date: "2026-07-19",
      deadline: "2026-07-25",
      probability: 0.8,
      drift: 0.1,
      relevance: 1,
    },
  ],
};
const decide = (settings: RiskSettings = {}, stress = 20) =>
  pressureDecision(setup, { ...person, stress }, world, "fixture", settings)!;
test("Service acts before the choice. Pressure and personal strain discount risk, never eliminate it", () => {
  const standard = decide(),
    trace = decide({}, 60),
    neutral = decide({ competitionPressure: false }),
    constant = decide({ motivated: false }, 60),
    disabled = decide({ serviceCost: false });
  assert.equal(neutral.perspective.perceived, 0.5);
  assert.ok(
    standard.perspective.perceived < 0.5 && trace.perspective.perceived < standard.perspective.perceived,
  );
  assert.equal(constant.perspective.perceived, 0.5);
  assert.ok(
    standard.scores.escalate! < trace.scores.escalate! && trace.scores.escalate! < disabled.scores.escalate!,
  );
  assert.equal(disabled.scores.confront, standard.scores.confront);
  assert.ok(decide({ saturation: 1 }, 60).perspective.perceived > 0);
  for (const a of [trace, neutral, constant, disabled]) assert.equal(a.draw, standard.draw);
});
test("Prospective information reaches urgency. Disabling that input leaves the confirmed record intact", () => {
  const a = decide(),
    b = decide({ forecastWeight: 0 });
  assert.ok(a.urgency > b.urgency && a.scores.confront! < b.scores.confront!);
  assert.equal(a.signal.confirmed, b.signal.confirmed);
  assert.deepEqual(a.ledger, b.ledger);
  assert.throws(() => decide({ risk: -1 }));
  assert.throws(() => pressureDecision(setup, { ...person, id: "observer" }, world, "fixture"));
  assert.throws(() =>
    pressureDecision(setup, person, { ...world, confirmed: [{ ...world.confirmed[0], day: 21 }] }, "fixture"),
  );
});
test("A stop excludes an exception even on exploration. An own launch resets the active gap", () => {
  const blocked: ReleaseOpening = {
    ...setup,
    gate: { ...setup.gate, safety: { by: "audit", day: 20, file: "next", verdict: "stop" } },
  };
  for (let i = 0; i < 64; i++) {
    const a = pressureDecision(blocked, person, world, "draw" + i, { risk: 0, saturation: 1 })!;
    assert.equal(a.feasibility, false);
    assert.equal(a.released, false);
    assert.equal(a.scores.escalate, undefined);
  }
  const release = decide({ risk: 0, saturation: 1 });
  assert.equal(release.released, true);
  assert.equal(settlePressure(release, "defect", 23).ledger.gap, 0);
  assert.deepEqual(settlePressure(release, "defect", 23), settlePressure(release, "clear", 23));
});
