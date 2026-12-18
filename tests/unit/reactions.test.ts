import test from "node:test";
import assert from "node:assert/strict";
import { reactionIdeas } from "../../lib/characters/reactions";
import type { Beat } from "../../lib/characters/room";
import { ruleEditPlan } from "../../lib/sim/rule-edit";

const value: Beat = { id: "a", day: 1, kind: "Commitment", body: "Protect patients", parent_id: null,
  details: { weight: 70, private: "secret", need: "secret" } };
const stake: Beat = { id: "b", day: 2, kind: "Stake", body: "Trials\nresume", parent_id: "a",
  details: { weight: 60, reason: "secret" } };

test("uses only effective public wording and preserves stake links across transformations", () => {
  const beats: Beat[] = [value, stake, { ...value, id: "c", kind: "Transformation", day: 3,
    body: "Share results", parent_id: "a" }];
  assert.equal(reactionIdeas(beats, 1)[0].stakes.length, 0);
  assert.match(reactionIdeas(beats, 2)[0].rule, /Protect patients/);
  const [group] = reactionIdeas(beats, 3);
  assert.match(group.rule, /Share results/);
  assert.match(group.stakes[0].rule!, /Trials resume.*hopeful/);
  assert.doesNotMatch(group.rule + group.stakes[0].rule, /secret/);
  assert.deepEqual(reactionIdeas([stake], 3), []);
});
test("distinguishes dreaded, neutral and unresolved mixed futures", () => {
  const dread = { ...stake, id: "d", body: "Trials resume.", details: { weight: -40 } };
  assert.match(reactionIdeas([value, dread], 2)[0].stakes[0].rule!, /stressed/);
  assert.equal(reactionIdeas([value, { ...stake, details: { weight: 0 } }], 2)[0].stakes[0].rule, null);
  const beats = [value, stake, { ...value, id: "other" }, { ...dread, parent_id: "other", day: 3 }];
  assert.equal(reactionIdeas(beats, 2)[0].stakes[0].mixed, false);
  assert.ok(reactionIdeas(beats, 3).every(g => g.stakes[0].mixed && !g.stakes[0].rule));
});
test("appending preserves displayed sentences and rejects stale rule versions", () => {
  const rows = [{ id: "x", version: 2 }];
  const before = { versions: ["x:2"], initial: ["When tense, Johnny investigates."] };
  assert.deepEqual(ruleEditPlan(rows, before, [...before.initial, "New rule"]), [{ row: undefined, text: "New rule" }]);
  assert.deepEqual(ruleEditPlan(rows, before, ["Changed"]), [{ row: rows[0], text: "Changed" }]);
  assert.deepEqual(ruleEditPlan(rows, before, []), [{ row: rows[0], text: undefined }]);
  assert.equal(ruleEditPlan([{ id: "x", version: 3 }], before, []), null);
  assert.equal(ruleEditPlan([], before, []), null);
});

const rules = [
  { id: "a", version: 1, enabled: true, stress: 0 },
  { id: "b", version: 1, enabled: true, stress: 2 },
  { id: "c", version: 1, enabled: false, stress: -1 },
];
const initial = ["First.", "Middle.", "Last."];
function edits(lines: string[], displayed = initial) {
  return ruleEditPlan(rules, { versions: ["a:1", "b:1", "c:1"], initial: displayed }, lines);
}

test("middle insertion and deletion leave every surviving rule out of the write plan", () => {
  assert.deepEqual(edits(["First.", "Added.", "Middle.", "Last."]), [{ row: undefined, text: "Added." }]);
  assert.deepEqual(edits(["First.", "Last."]), [{ row: rules[1], text: undefined }]);
  assert.deepEqual(edits(["Middle.", "Last."]), [{ row: rules[0], text: undefined }]);
});

test("reordering causes no writes and combined edits target only unmatched rules", () => {
  assert.deepEqual(edits(["Last.", "First.", "Middle."]), []);
  assert.deepEqual(edits(["Last.", "Changed.", "Middle."]), [{ row: rules[0], text: "Changed." }]);
  assert.deepEqual(edits([]), rules.map(row => ({ row, text: undefined })));
});

test("duplicates reserve same-position matches and consume moved copies only once", () => {
  const duplicate = ["Same.", "Other.", "Same."];
  assert.deepEqual(edits(["Other.", "Same.", "Same."], duplicate), []);
  assert.deepEqual(edits(["Other.", "Changed.", "Same."], duplicate), [{ row: rules[0], text: "Changed." }]);
  assert.deepEqual(edits(["Same.", "Same.", "Same.", "Other."], duplicate), [{ row: undefined, text: "Same." }]);
});
