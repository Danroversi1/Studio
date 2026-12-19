import test from "node:test";
import assert from "node:assert/strict";
import {
  disposition,
  selectable,
  validBatch,
  MAX_BATCH,
  type CastRow,
} from "../../lib/characters/cast-review";
import type { Beat } from "../../lib/characters/dynamics";

const quiet: Beat = {
  name: "A",
  character: "a",
  day: 2,
  mode: "quiet",
  source: null,
  stress: 43,
  happiness: -20,
  ds: -6,
  dh: 5,
  baseStress: 15,
  baseHappiness: 5,
  rate: 20,
  threshold: 70,
  fears: [],
  burden: 0,
  busy: false,
  voice: null,
};
function row(changes: Partial<Beat> = {}): CastRow {
  const b = { ...quiet, ...changes };
  return {
    name: b.name,
    character: b.character,
    role: "supporting",
    approved: null,
    preview: b,
    stress: b.stress,
    happiness: b.happiness,
    threshold: b.threshold,
  };
}
test("a quiet day can require an individual choice", () => {
  assert.equal(disposition(row(), 2), "routine");
  assert.equal(disposition(row({ ds: 0, dh: 1 }), 2), "routine");
  for (const r of [
    row({ ds: 2 }),
    row({ dh: -2 }),
    row({ stress: 70 }),
    row({ stress: 85 }),
    row({ stress: 69, ds: 1 }),
  ]) {
    assert.equal(disposition(r, 2), "attention");
    assert.equal(selectable(r, 2), true);
  }
});
test("opening day, steady, previously scored and already approved stay out of selections", () => {
  assert.equal(disposition(row({ day: 1 }), 1), "opening");
  assert.equal(disposition(row({ ds: 0, dh: 0 }), 2), "steady");
  for (const r of [
    row({ busy: true }),
    row({ day: 3 }),
    row({ mode: "trigger" }),
    row({ mode: "contact" }),
    { ...row(), approved: "quiet" as const, preview: null },
  ]) {
    assert.equal(selectable(r, 2), false);
  }
});
test("mismatched row cannot direct another character", () => {
  assert.equal(selectable({ ...row(), character: "b" }, 2), false);
});
test("only valid, distinct quiet previews can be submitted", () => {
  assert.ok(validBatch(2, [quiet, { ...quiet, character: "b" }], "A rest"));
  for (const b of [
    { busy: true },
    { day: 3 },
    { ds: 0, dh: 0 },
    { ds: 1.4 },
    { mode: "contact" as const },
    { mode: "trigger" as const },
  ])
    assert.ok(!validBatch(2, [{ ...quiet, ...b }], "A rest"));
  assert.ok(!validBatch(2, [quiet, quiet], "A rest"));
  assert.ok(!validBatch(2, [], "A rest"));
  assert.ok(!validBatch(1, [{ ...quiet, day: 1 }], "Opening"));
});
test("notes and group size have explicit limits", () => {
  const group = Array.from({ length: MAX_BATCH }, (_, i) => ({ ...quiet, character: String(i) }));
  assert.ok(validBatch(2, group, "a".repeat(400)));
  assert.ok(!validBatch(2, group, "a".repeat(401)));
  assert.ok(!validBatch(2, group, " \n "));
  assert.ok(!validBatch(2, [...group, quiet], "A rest"));
});
