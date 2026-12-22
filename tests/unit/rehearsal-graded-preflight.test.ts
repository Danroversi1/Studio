import assert from "node:assert/strict";
import test from "node:test";
import { availability, hasCapacity } from "../../lib/rehearsal/graded-preflight";
import { editions, GRADED_SIZE, GradedSample } from "../../lib/rehearsal/graded-sample";
import { readingOdds } from "../../lib/rehearsal/graded-demand";

test("Coverage needs two distinct editions on both axes and no key reuse", () => {
  const keys = GRADED_SIZE * 3;
  assert.equal(hasCapacity(2, 2, 2, keys), true);
  assert.equal(hasCapacity(10, 10, 1, keys), false);
  assert.equal(hasCapacity(10, 1, 10, keys), false);
  assert.equal(hasCapacity(10, 10, 10, keys - 1), false);
  assert.deepEqual(availability(0), { expected: 0, chanceOfTwoWindows: 0 });
  const conditional = availability(0.05);
  assert.ok(conditional.chanceOfTwoWindows > 0.995 && conditional.chanceOfTwoWindows < 0.996);
  assert.throws(() => availability(Number.NaN));
});

test("Every report pair appears 655 or 656 times with immutable indexed draws", () => {
  assert.equal(GRADED_SIZE, 65_536);
  const counts = Array<number>(100).fill(0);
  for (let i = 0; i < GRADED_SIZE; i++) {
    const { second, third } = editions(i);
    counts[third * 10 + second]++;
  }
  assert.ok(counts.every(n => n === 655 || n === 656));
  for (const n of [-1, 0.2, GRADED_SIZE]) assert.throws(() => editions(n));
  const sample = (i: number) => new GradedSample(i, "r", "s", "a", "b");
  assert.notEqual(sample(0).reading("r", "s", "x"), sample(1).reading("r", "s", "x"));
  assert.equal(sample(1).reading("r", "s", "x"), sample(1).reading("r", "s", "x"));
  assert.equal(sample(0).update("r", "s", "x"), undefined);
  assert.throws(() => new GradedSample(0, "r", "s", "a", "a"));
});

test("Unknown trust remains distinct from low trust and no cutoff forces doubt", () => {
  const actual = readingOdds(33 / 45, 0, null, false);
  const next = readingOdds(34 / 45, 0, null, false);
  assert.ok(Math.abs(actual.doubt - 0.49) < 1e-12);
  assert.ok(Math.abs(next.doubt - actual.doubt - 0.6 / 45) < 1e-12);
  assert.ok(readingOdds(33 / 45, 0, 0, false).doubt > actual.doubt);
  for (const trust of [null, 0, 49, 50, 51, 60, 100])
    for (const a of [0, 0.4, 0.75, 1])
      for (const p of [0, 1]) {
        const { doubt, need } = readingOdds(a, p, trust, true);
        assert.ok(doubt < 1 && need >= 0 && doubt + need <= 1);
      }
});
