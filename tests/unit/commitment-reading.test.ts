import assert from "node:assert/strict";
import test from "node:test";
import { focusAt, perceivedRisk, type Commitment } from "../../lib/rehearsal/commitment-reading";

const scope = { film: "newsroom", actor: "editor", day: 8 };
const story: Commitment = { ...scope, day: 3, source: "scoop", weight: 70, threat: "delay" };
const credibility: Commitment = { ...story, source: "credibility", weight: 90, threat: "action" };

test("A newsroom decision follows the reader's own strongest earlier commitment", () => {
  const rows = [
    { ...story, actor: "producer", weight: 100 },
    { ...story, film: "other", weight: 100 },
    { ...story, day: 8, weight: 100 },
    { ...credibility, day: 9, weight: 0 },
    credibility,
    story,
  ];
  assert.deepEqual(focusAt(scope, rows), { threat: "action", sources: ["credibility"], weight: 90 });
  assert.equal(focusAt({ ...scope, day: 9 }, rows).threat, "delay");
  assert.deepEqual(focusAt(scope, [{ ...credibility, day: 6, weight: 0 }, ...rows]), {
    threat: "delay",
    sources: ["scoop"],
    weight: 70,
  });
  assert.deepEqual(focusAt({ ...scope, day: 3 }, rows), { threat: "neutral", sources: [], weight: 0 });
});

test("Agreement survives a tie. Opposed or unmapped priorities give no directional bias", () => {
  const urgent = { ...story, weight: 90 };
  const source: Commitment = { ...urgent, source: "access", threat: "unmapped" };
  for (const list of [
    [urgent, credibility],
    [urgent, source],
    [source, story],
  ]) {
    assert.equal(focusAt(scope, list).threat, "neutral");
  }
  const agreed = [urgent, { ...urgent, source: "deadline" }];
  assert.deepEqual(focusAt(scope, agreed), { threat: "delay", sources: ["deadline", "scoop"], weight: 90 });
  assert.deepEqual(focusAt(scope, agreed), focusAt(scope, [...agreed].reverse()));
  assert.throws(() => focusAt(scope, [story, { ...story, weight: 50 }]));
  assert.throws(() => focusAt(scope, [{ ...story, weight: 101 }]));
});

test("Strain amplifies the dominant threat. Calibration only reduces discounting", () => {
  assert.equal(perceivedRisk(0.65, "delay", 1, 0), 0.4225);
  assert.equal(perceivedRisk(0.65, "delay", 1, 0.35), 0.65);
  assert.equal(perceivedRisk(0.65, "delay", 0.5, 0.25), 0.6175);
  assert.equal(perceivedRisk(0.65, "action", 1, 0.35), 0.7725);
  assert.equal(perceivedRisk(0.65, "neutral", 1, 0), 0.65);
  assert.equal(perceivedRisk(0.65, "action", 0, 0), 0.65);
  assert.throws(() => perceivedRisk(0.65, "action", 1, 0.36));
  assert.throws(() => perceivedRisk(NaN, "delay", 1, 0));
  assert.throws(() => perceivedRisk(0.65, "neutral", -1, 0));
});
