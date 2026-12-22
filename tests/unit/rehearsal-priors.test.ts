import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../lib/rehearsal/engine";
import { createMind, observe, predict } from "../../lib/rehearsal/mind";
import type { Actor, Seed, Tactic } from "../../lib/rehearsal/types";

function person(id: string, kind: "Fear" | "Aspiration"): Actor {
  return {
    id,
    name: id,
    role: "supporting",
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    rate: 20,
    threshold: 60,
    scored: false,
    views: [],
    concerns: [{ id, title: "Save the workshop", test: "Read the contract", intensity: 60, fade: 0, kind }],
  };
}

function opening(): Seed {
  const a = person("Ash", "Aspiration");
  const b = person("Birch", "Fear");
  a.views = [{ partner: b.id, trust: 20 }];
  return { day: 4, actors: [a, b], regions: [], anchor: null, today: "2026-12-19", exposures: [] };
}

test("Only the observer uses a dated prior. A surprise changes tomorrow's approach and prediction", () => {
  const seed = opening();
  const baseline = run(seed);
  const [a, b] = seed.actors;
  a.expectations = [{ target: b.id, expected: "consult", day: 2 }];
  const before = structuredClone(seed);
  const result = run(seed);
  const [first, second] = result.scenes;
  const [mine, theirs] = first.readings;
  assert.equal(first.day, 4);
  assert.equal(baseline.scenes[0].readings[0].expected, "pause");
  assert.equal(mine.expected, "consult");
  assert.equal(mine.basis, "Observer’s prior on Day 2.");
  assert.equal(mine.sourceDay, undefined);
  assert.equal(mine.observed, "verify");
  assert.equal(mine.nextExpected, "verify");
  assert.deepEqual(theirs, baseline.scenes[0].readings[1]);
  const tomorrow = result.steps.find((s) => s.day === 5 && s.actor === a.id)!;
  assert.equal(tomorrow.turn?.kind, "respond");
  assert.equal(tomorrow.goal?.tactic, "consult");
  assert.deepEqual(tomorrow.goal?.responseTo, {
    target: b.id,
    day: 4,
    expected: "consult",
    actual: "verify",
  });
  assert.equal(second.day, 5);
  assert.equal(second.readings[0].expected, "verify");
  assert.match(second.readings[0].basis, /observation on Day 4/);
  assert.deepEqual(seed, before);
  assert.deepEqual(run(seed), result);
});

test("An accurate opening prediction averts the fallback surprise without changing the witnessed choice", () => {
  const seed = opening();
  const [a, b] = seed.actors;
  a.expectations = [{ target: b.id, expected: "verify", day: seed.day }];
  const result = run(seed);
  assert.equal(result.scenes[0].readings[0].observed, "verify");
  const tomorrow = result.steps.find((s) => s.day === 5 && s.actor === a.id)!;
  assert.equal(tomorrow.goal?.tactic, "press");
  assert.equal(tomorrow.goal?.responseTo, undefined);
});

test("Priors cannot arrange an encounter. A late first meeting still uses the frozen opening", () => {
  const seed = opening();
  const [a, b] = seed.actors;
  a.views = [];
  a.expectations = [{ target: b.id, expected: "press", day: 3 }];
  assert.equal(run(seed).scenes.length, 0);
  a.concerns[0].kind = "Fear";
  a.concerns[0].title = "Ask Birch about the workshop";
  const first = run(seed).scenes[0];
  assert.equal(first.day, 7);
  assert.equal(first.readings[0].expected, "press");
  delete a.expectations;
  const baseline = run(seed);
  for (const invalid of [
    { target: b.id, expected: "press" as const, day: 5 },
    { target: b.id, expected: "press" as const, day: 0 },
    { target: b.id, expected: "unknown" as Tactic, day: 3 },
    { target: "absent", expected: "press" as const, day: 3 },
  ]) {
    a.expectations = [invalid];
    assert.deepEqual(run(seed), baseline);
  }
  a.expectations = [];
  assert.deepEqual(run(seed), baseline);
});

test("A retired prior cannot return when the observation expires, or be erased in an earlier replay", () => {
  const mind = createMind();
  const prior = { target: "Birch", expected: "press" as const, day: 2 };
  const guess = (day: number) =>
    predict(mind, prior.target, "consult", 20, day, { day: 4, expectations: [prior] });
  const first = guess(4);
  assert.equal(first.expected, "press");
  observe(mind, prior.target, 4, first.expected, "verify");
  assert.equal(guess(11).expected, "verify");
  assert.equal(guess(12).expected, "pause");
  assert.match(guess(12).basis, /Low trust/);
  observe(mind, prior.target, 12, "pause", "consult");
  assert.deepEqual(guess(4), first);
});
