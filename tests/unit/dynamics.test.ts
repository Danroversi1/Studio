import test from "node:test";
import assert from "node:assert/strict";
import { direction, dynamicsError } from "../../lib/characters/dynamics";
const beat = { stress: 53, ds: 7, threshold: 60, voice: "Counts every word.", source: null };
test("threshold is inclusive and uses the character's voice", () => {
  const cue = direction(beat);
  assert.equal(cue.label, "Breaking point reached");
  assert.equal(cue.voice, beat.voice);
});
test("a higher personal threshold leaves the voice alone", () => {
  assert.equal(direction({ ...beat, threshold: 61 }).voice, null);
});
test("remaining above threshold keeps the pressure cue even if stress eased", () => {
  const cue = direction({ ...beat, stress: 70, ds: -7, voice: " " });
  assert.equal(cue.label, "Still under pressure");
  assert.match(cue.voice ?? "", /shorter answer/);
});
test("rule can provide different actions on pressure and relief", () => {
  const source = { id: "1", label: "Loss", stress: 0, happiness: 0, tendency: "Wait", relief: "Call home" };
  assert.equal(direction({ ...beat, source }).action, "Wait");
  const cue = direction({ ...beat, source, stress: 60, ds: -1 });
  assert.equal(cue.action, "Call home");
  assert.equal(cue.label, "Pressure lifts");
  assert.equal(cue.voice, null);
});
test("private contact reason stays out of the performance cue", () => {
  const cue = direction({
    ...beat,
    source: { id: "2", label: "A", reason: "secret", trust: 90, opening: 100 },
  });
  assert.deepEqual(cue, direction(beat));
});

test("the director can distinguish a stale day, profile, and locked withdrawal", () => {
  assert.match(dynamicsError("Day changed", "P0001"), /story day changed/);
  assert.match(dynamicsError("Temperament changed", "P0001"), /Temperament changed/);
  assert.match(dynamicsError("Later score exists", "P0001"), /no longer withdraw/);
});
test("unknown diagnostics cannot expose database details", () => {
  for (const code of ["P0001", "42501", "23514"])
    assert.doesNotMatch(dynamicsError("private row detail", code), /private row/);
});
