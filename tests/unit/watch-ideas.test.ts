import test from "node:test";
import assert from "node:assert/strict";
import type { Entry } from "../../lib/characters/concerns";
import { watchIdeas } from "../../lib/bubbles/watch-ideas";

function concern(title: string, condition: string, id = "one"): Entry {
  return {
    id, root_id: id, day: 2, seq: 1, action: "open", note: "Confidential", intensity: 5, fade: 1,
    kind: "Fear", title, settle_when: condition, event_id: null, event_title: null, event_day: null,
    stake_id: null, use_in_room: false, withdrawn_at: null, withdrawal_reason: null,
  };
}

test("a current concern and corroborating rule suggest only public search terms", () => {
  const examples: [string, string, string, string[]][] = [
    ["Run an experiment", "Need replication", "Focus on falsification", ["AI evaluation awareness", "AI benchmark contamination"]],
    ["Risk of escalation", "Check attribution", "Find other suspects", ["disinformation attribution", "deepfake evidence"]],
    ["Advise cabinet", "A revised briefing", "Geopolitical risk", ["AI chip export controls", "US China AI competition"]],
    ["Rewrite an essay", "Preserve caveats", "Examine framing", ["AI media hype", "AI public perception"]],
    ["Protect the newsroom", "Verify key facts", "Reporting standards", ["AI safety whistleblowers", "AI oversight hearing"]],
  ];
  for (const [title, condition, rule, expected] of examples) {
    assert.deepEqual(watchIdeas(2, [concern(title, condition)], [rule], []), expected);
  }
});

test("no suggestion for stale, future, unsupported, divided or ambiguous evidence", () => {
  const a = concern("Testing", "Replication");
  const b = concern("Newsroom", "Verify", "two");
  const rules = ["Reporting standards", "Seek counterevidence"];
  for (const history of [
    [{ ...a, day: 3 }], [{ ...a, withdrawn_at: "later" }], [{ ...a, intensity: 0 }],
    [a, { ...a, id: "next", seq: 2, action: "resolve" as const }], [a, b],
    [concern("Testing", ""), concern("Replication", "", "two")],
  ]) assert.deepEqual(watchIdeas(2, history, rules, []), []);
  assert.deepEqual(watchIdeas(7, [a], rules, []), []);
  assert.deepEqual(watchIdeas(2, [a], ["Reporting standards"], []), []);
  assert.deepEqual(watchIdeas(2, [a], rules, ["benchmark"]), ["AI evaluation awareness"]);
  assert.deepEqual(watchIdeas(2, [a], rules, ["AI"]), []);
});
