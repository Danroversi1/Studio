import test from "node:test";
import assert from "node:assert/strict";
import { prepareDilemma, readSeed, cueFor, triggers } from "../../lib/characters/dilemmas";
import type { Arc, Beat } from "../../lib/characters/room";
const root: Beat = {
  kind: "Commitment",
  body: "Protect trust",
  id: "trust",
  parent_id: null,
  day: 1,
  details: { weight: 90, need: "director only", private: "Avoid looking weak" },
};
const arc: Arc = {
  today: 4,
  initial: undefined,
  role: "supporting",
  changes: [],
  start: null,
  knowledge: [
    { day: 2, body: "Report arrived" },
    { day: 4, body: "Later briefing" },
  ],
  beats: [
    root,
    { ...root, id: "safety", body: "Protect lives", details: { weight: 85 } },
    { ...root, id: "news", body: "Later discovery", day: 3, kind: "Revelation" },
    { ...root, id: "aud", kind: "Audience", body: "Secret deal" },
    { ...root, id: "stake", kind: "Stake", body: "Closure", parent_id: "trust", details: { weight: -80 } },
    {
      ...root,
      id: "revision",
      kind: "Transformation",
      body: "Be candid",
      day: 4,
      parent_id: "trust",
      details: { weight: 60 },
    },
  ],
};
const pair = ["trust", "safety"];
const early = prepareDilemma(arc, 2, {}, { pair, premise: "" });
const a = {
  protect: "Trust",
  action: "Seal the envelope",
  cost: "The safety team loses a day",
  reaction: "When pressed, he stalls.",
  source: 1,
};
const b = {
  protect: "Safety",
  action: "Publish the warning",
  cost: "He breaks a promise",
  reaction: "When danger rises, he warns the team.",
  source: 4,
};
const raw = { viable: true, question: "Whose trust?", situation: "The hearing begins in one minute.", a, b };
test("the trigger and sources respect the story day and director-only boundaries", () => {
  assert.deepEqual(triggers(arc, 2), ["Day 2 · Report arrived"]);
  assert.equal(early.trigger, "Day 2 · Report arrived");
  assert.doesNotMatch(JSON.stringify(early), /director only|Later|Secret deal|Be candid/);
  assert.match(JSON.stringify(early), /desirability -80/);
  assert.match(JSON.stringify(early), /Avoid looking weak/);
});
test("explicit selection follows the effective transformation and excludes superseded wording", () => {
  const ctx = prepareDilemma(arc, 4, { beliefs: "Profile value" }, { pair, premise: "Hypothesis" });
  assert.equal(ctx.trigger, "Hypothesis");
  assert.equal(ctx.evidence[0].text, "Be candid");
  assert.doesNotMatch(JSON.stringify(ctx), /Protect trust|Profile value|weak/);
});
test("invalid day, missing or duplicate roots, and insufficient input fail before billing", () => {
  for (const ids of [["trust"], ["trust", "trust"], ["trust", "missing"]])
    assert.throws(() => prepareDilemma(arc, 2, {}, { pair: ids, premise: "" }));
  assert.throws(() => prepareDilemma(arc, 5, {}, { pair, premise: "" }));
  assert.throws(() => prepareDilemma({ ...arc, beats: [] }, 1, { knows: "secret" }, { pair: [], premise: "" }));
});
test("day one can use the author's profile without writing a commitment", () => {
  const ctx = prepareDilemma(
    { ...arc, beats: [] },
    1,
    { beliefs: "Openness", fears: "Shame", knows: "Later" },
    { pair: [], premise: "" },
  );
  assert.deepEqual(
    ctx.evidence.map((s) => s.text),
    ["Openness", "Shame"],
  );
  assert.equal(ctx.trigger, "");
});
test("model output cannot cite missing evidence, repeat one side or swap selected commitments", () => {
  for (const source of [0, 1, 2, 3, 4.5, 9]) assert.throws(() => readSeed({ ...raw, b: { ...b, source } }, early));
  assert.throws(() => readSeed({ ...raw, b: { ...b, action: a.action } }, early));
  assert.throws(() => readSeed({ ...raw, a: b, b: a }, early));
});
test("no viable conflict remains an explanation without playable actions", () => {
  assert.deepEqual(readSeed({ ...raw, viable: false, question: "Both goals agree." }, early), {
    reason: "Both goals agree.",
  });
});
test("each cue gets a separate action without copying hidden notes or the other action", () => {
  const result = readSeed(raw, early);
  assert.ok("seed" in result);
  assert.equal(result.seed.b.source.text, "Protect lives");
  const left = cueFor(result.seed, "a");
  assert.match(left, /Seal the envelope/);
  assert.doesNotMatch(left, /Publish the warning|looking weak/);
  assert.match(cueFor(result.seed, "b"), /Publish the warning/);
  assert.ok(left.length <= 1500);
});
test("a solo dilemma still needs distinct motive wording", () => {
  const evidence = early.evidence.map((x) => ({ ...x, text: "Shared value" }));
  assert.throws(() => readSeed(raw, { ...early, evidence }), /Duplicate choices/);
});
