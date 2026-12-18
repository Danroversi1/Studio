import test from "node:test";
import assert from "node:assert/strict";
import {
  sceneHistory,
  unsupportedSources,
  roomBrief,
  activeValues,
  supportFor,
  type Arc,
  type Beat,
} from "../../lib/characters/room";

const value: Beat = {
  id: "v",
  day: 1,
  kind: "Commitment",
  body: "Openness",
  parent_id: null,
  details: { weight: 80, need: "director secret" },
};
const arc: Arc = {
  role: "supporting",
  initial: undefined,
  start: null,
  today: 4,
  changes: [{ day: 4, d_stress: 90, d_happiness: 0, note: "future", kind: "event" }],
  knowledge: [
    { day: 2, body: "briefing" },
    { day: 4, body: "future" },
  ],
  beats: [
    value,
    { ...value, id: "a", kind: "Audience", body: "viewer secret" },
    { ...value, id: "e", kind: "Exception", body: "Locked a drawer", day: 2, parent_id: "v" },
    { ...value, id: "t", kind: "Transformation", day: 3, parent_id: "v", body: "Privacy" },
  ],
};
test("exceptions preserve commitments and transformations are dated", () => {
  assert.equal(activeValues(arc.beats, 2)[0].body, "Openness");
  assert.equal(activeValues(arc.beats, 3)[0].body, "Privacy");
  assert.equal(activeValues(arc.beats, 3)[0].id, "v");
});
test("historical prompts exclude later and director-only knowledge", () => {
  const brief = roomBrief(arc, 2, { knows: "future", voice: "whispers" }).join("\n");
  assert.match(brief, /whispers/);
  assert.match(brief, /briefing/);
  assert.doesNotMatch(brief, /future|secret|Privacy|Very stressed/);
  assert.match(roomBrief(arc, 4, {}).join("\n"), /Very stressed/);
  assert.throws(() => roomBrief(arc, 5, {}));
});
test("evidence is restricted to unique supplied sources", () => {
  assert.deepEqual(supportFor(["one", "two"], [0, 1, 2, 2, 3, -1, 1.5]), ["one", "two"]);
});
test("scene proposals get only approved, dated character evidence", () => {
  assert.doesNotMatch(sceneHistory(arc.beats, 1), /secret|Locked|Privacy/);
  assert.match(sceneHistory(arc.beats, 2), /Locked/);
  assert.doesNotMatch(sceneHistory(arc.beats, 3), /Openness/);
  assert.deepEqual(
    unsupportedSources(
      "A",
      ["x", "y"],
      [
        { name: "a", research: [{ item_id: "x" }] },
        { name: "B", research: [{ item_id: "y" }] },
      ],
    ),
    ["y"],
  );
});
test("past interviews preserve identity but withhold undated knowledge and relationships", () => {
  const identity = ["backstory", "desires", "fears", "beliefs", "expertise", "voice", "pressure", "stress_voice"];
  const current = ["relationships", "knows", "misbeliefs", "conceals"];
  const profile = Object.fromEntries([...identity, ...current].map((k) => [k, "field-" + k]));
  const past = roomBrief(arc, 2, profile);
  const now = roomBrief(arc, 4, profile);
  for (const key of identity) assert.ok(past.includes(key + " — field-" + key));
  for (const key of current) {
    assert.ok(!past.join(" ").includes("field-" + key));
    assert.ok(now.includes(key + " — field-" + key));
  }
});
