import test from "node:test";
import assert from "node:assert/strict";
import {
  automatic,
  motivations,
  prepareConflict,
  readConflict,
  playFocus,
} from "../../lib/characters/motivations";
import type { Arc, Beat } from "../../lib/characters/room";
const value: Beat = {
  id: "x",
  kind: "Commitment",
  body: "Protect patients",
  day: 1,
  parent_id: null,
  details: { weight: 80, private: "Fear blame", need: "director secret" },
};
const arc: Arc = {
  today: 3,
  start: null,
  initial: undefined,
  changes: [],
  knowledge: [],
  role: "supporting",
  beats: [
    value,
    {
      ...value,
      id: "stake",
      kind: "Stake",
      body: "A rushed launch",
      parent_id: "x",
      details: { weight: -90, reason: "Incomplete trials" },
    },
    { ...value, id: "other", kind: "Audience", body: "Hidden twist" },
    {
      ...value,
      id: "change",
      day: 3,
      kind: "Transformation",
      parent_id: "x",
      body: "Protect funding",
      details: { weight: 85 },
    },
  ],
};
const options = {
  a: motivations(arc, 1, {}),
  b: motivations({ ...arc, beats: [] }, 1, {
    desires: "Open access",
    conceals: "A lie",
    knows: "Future knowledge",
  }),
};
test("dated priorities exclude audience notes, underlying needs and later revisions", () => {
  assert.deepEqual(
    options.a.map((x) => x.text),
    ["Protect patients", "Fear blame", "A rushed launch — Incomplete trials"],
  );
  assert.doesNotMatch(JSON.stringify(options), /secret|Hidden twist|funding|Future knowledge|A lie/);
  assert.match(options.a[2].label, /-90.*Protect patients/);
  assert.deepEqual(
    options.b.map((x) => x.text),
    ["Open access"],
  );
  assert.throws(() => motivations(arc, 4, {}));
});
test("a linked stake follows its transformed commitment and a stale direction stops", () => {
  const later = motivations(arc, 3, {});
  assert.match(later[1].label, /Protect funding/);
  for (const old of options.a) assert.throws(() => playFocus(later, old));
  assert.throws(() => playFocus(motivations({ ...arc, beats: [] }, 1, {}), options.a[0]));
});
test("only a verified priority from that speaker enters the performance", () => {
  assert.equal(playFocus(options.b, null), undefined);
  assert.throws(() => playFocus(options.a, options.b[0]));
  assert.throws(() => playFocus(options.a, { ...options.a[0], text: "Fabrication" }));
  assert.doesNotMatch(playFocus(options.b, options.b[0])!, /patients|blame/);
});
const cue = "The hearing starts in two minutes.";
const context = prepareConflict(options, { a: options.a[2], b: null }, 1, cue);
const a = { protect: "Care", action: "Withhold the file", cost: "Delay", reaction: "Pause", source: 1 };
const b = { ...a, protect: "Access", action: "Publish the file", cost: "Risk", source: 2 };
const draft = { viable: true, situation: "Outside the hearing", question: "Publish or wait?", a, b };
test("pinning a priority limits the sources and retains each character's original evidence", () => {
  const r = readConflict(draft, context);
  assert.equal(context.evidence.length, 2);
  assert.ok("seed" in r);
  assert.deepEqual(r.seed.a.source, options.a[2]);
  assert.deepEqual(r.seed.b.source, options.b[0]);
  assert.equal(r.seed.trigger, cue);
});
test("reject crossed citations, missing sources and duplicate actions", () => {
  for (const bad of [
    { a: { ...a, source: 2 }, b: { ...b, source: 1 } },
    { b: { ...b, source: 3 } },
    { b: { ...b, action: a.action } },
  ])
    assert.throws(() => readConflict({ ...draft, ...bad }, context));
});
test("an unsupported conflict can be declined without inventing a choice", () => {
  assert.deepEqual(readConflict({ ...draft, viable: false, question: "They agree." }, context), {
    reason: "They agree.",
  });
});
test("invalid or missing inputs stop before a paid request", () => {
  for (const bad of ["  ", "a".repeat(801)]) assert.throws(() => prepareConflict(options, automatic, 1, bad));
  assert.throws(() => prepareConflict({ ...options, b: [] }, automatic, 1, cue));
  assert.throws(() => prepareConflict(options, { a: options.b[0], b: null }, 1, cue));
});
test("two characters can protect the same value with opposing actions", () => {
  const left = options.a[0];
  const right = { ...left, root: "other" };
  const shared = prepareConflict({ a: [left], b: [right] }, automatic, 1, cue);
  const result = readConflict(draft, shared);
  assert.ok("seed" in result);
  assert.deepEqual(result.seed.a.source, left);
  assert.deepEqual(result.seed.b.source, right);
  assert.throws(() => readConflict({ ...draft, b: { ...b, source: 1 } }, shared));
  assert.throws(() => readConflict({ ...draft, a: { ...a, source: 2 }, b: { ...b, source: 1 } }, shared));
  assert.throws(() => readConflict({ ...draft, b: { ...b, action: a.action } }, shared));
});
test("only negative stakes direct a speaker to prevent a future", () => {
  for (const weight of [-1, 0, 80]) {
    const pool = motivations({ ...arc, beats: [value, { ...arc.beats[1], details: { weight } }] }, 1, {});
    const stake = pool.find((x) => x.desirability === weight)!;
    // The client cannot change the sign of a server-verified stake.
    const text = playFocus(pool, { ...stake, desirability: -weight })!;
    assert.equal(text.includes("Prevent this future."), weight < 0);
  }
  for (const x of [options.a[0], options.a[1], options.b[0]])
    assert.doesNotMatch(playFocus([x], x)!, /future|negative/i);
});
