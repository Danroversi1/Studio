import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SHIFT, isStressLevel, simDayOf, stateForPrompt, stateNote, stressLevel, STRESS_LEVEL_LABEL, tally, voiceState } from "../../lib/characters/state";
import { stressLabel } from "../../lib/sim/rules";

test("stress levels use the same bands as the labels on World & Time", () => {
  for (const v of [-100, -60, -59, -20, -19, 0, 19, 20, 59, 60, 100]) assert.equal(STRESS_LEVEL_LABEL[stressLevel(v)], stressLabel(v), String(v));
  assert.ok(isStressLevel("tense") && !isStressLevel("furious") && !isStressLevel(3));
});

test("state adds the approved changes to where she started them, up to a story day", () => {
  const start = { start_stress: 10, start_happiness: 0 };
  const changes = [{ day: 1, d_stress: 15, d_happiness: -5 }, { day: 3, d_stress: 40, d_happiness: -20 }, { day: 6, d_stress: -30, d_happiness: 10 }];
  assert.deepEqual(tally(start, changes, null), { stress: 35, happiness: -15 });
  assert.deepEqual(tally(start, changes, 3), { stress: 65, happiness: -25 }, "a scene on day 3 doesn't know about day 6's relief");
  assert.deepEqual(tally(start, changes, 0), { stress: 10, happiness: 0 }, "before day 1: where she started them");
  assert.deepEqual(tally(undefined, [{ day: 1, d_stress: 200, d_happiness: -200 }], null), { stress: 100, happiness: -100 }, "bounded");
});

test("a story date maps to the simulation's day (day 1 = start date)", () => {
  assert.equal(simDayOf("2026-11-18", "2026-11-18"), 1);
  assert.equal(simDayOf("2026-11-18", "2026-11-20"), 3);
  assert.equal(simDayOf("2026-11-18", "2026-11-10"), -7);
  assert.equal(simDayOf(null, "2026-11-20"), null);
  assert.equal(simDayOf("2026-11-18", null), null);
});

test("voice shift: Studio's default by level, with their pressure habits when tense", () => {
  const calm = voiceState({ stress: -70, happiness: 30, asOf: "now" });
  assert.equal(calm.stress, "Very calm");
  assert.equal(calm.mood, "Happy");
  assert.equal(calm.shift, DEFAULT_SHIFT.very_calm);
  assert.equal(calm.shift_by, "studio");
  const tense = voiceState({ stress: 45, happiness: 0, pressure: "makes lists out loud", asOf: "now" });
  assert.equal(tense.stress, "Tense");
  assert.ok(tense.shift.startsWith(DEFAULT_SHIFT.tense) && tense.shift.includes("makes lists out loud"));
  assert.ok(!voiceState({ stress: 0, happiness: 0, pressure: "makes lists out loud", asOf: "now" }).shift.includes("lists"), "pressure habits stay out when steady");
  assert.notEqual(DEFAULT_SHIFT.steady, DEFAULT_SHIFT.very_stressed);
});

test("her own description of the stress voice wins over the default", () => {
  const s = voiceState({ stress: 80, happiness: -40, stressVoice: "Stops using contractions. Answers questions with questions.", pressure: "x", asOf: "story date 2026-11-20" });
  assert.equal(s.shift_by, "director");
  assert.ok(s.shift.includes("Very stressed right now") && s.shift.includes("Stops using contractions"));
  assert.ok(!s.shift.includes(DEFAULT_SHIFT.very_stressed));
});

test("a level she sets for one scene overrides the tracked level and says so", () => {
  const s = voiceState({ stress: 80, happiness: 0, doing: 2.5, override: "calm", asOf: "story date 2026-11-20" });
  assert.equal(s.stress, "Calm");
  assert.equal(s.source, "scene");
  assert.equal(s.doing, null, "the tracked daily score doesn't describe a feeling she set by hand");
  assert.equal(stateNote("Johnny", s), "Johnny: Calm (set for this scene)");
  assert.equal(stateNote("Johnny", voiceState({ stress: 80, happiness: 0, asOf: "now" })), "Johnny: Very stressed");
  assert.equal(stateNote("The President", null), "The President: not tracked");
});

test("what a writing call receives: labels and the shift, no raw scale numbers", () => {
  const p = stateForPrompt(voiceState({ stress: 45, happiness: -30, doing: 3.5, asOf: "now" }))!;
  assert.deepEqual(Object.keys(p), ["stress", "mood", "how_they_are_doing_0_to_10", "as_of", "voice_shift"]);
  assert.equal(p.stress, "Tense");
  assert.equal(p.mood, "Low");
  assert.equal(stateForPrompt(null), null);
  assert.ok(!("how_they_are_doing_0_to_10" in stateForPrompt(voiceState({ stress: 0, happiness: 0, asOf: "story date 2026-11-20" }))!));
});
