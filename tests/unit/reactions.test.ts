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
  assert.deepEqual(ruleEditPlan(rows, before, [...before.initial, "New rule"]), ["keep"]);
  assert.deepEqual(ruleEditPlan(rows, before, ["Changed"]), ["edit"]);
  assert.deepEqual(ruleEditPlan(rows, before, []), ["edit"]);
  assert.equal(ruleEditPlan([{ id: "x", version: 3 }], before, []), null);
  assert.equal(ruleEditPlan([], before, []), null);
});
