import test from "node:test";
import assert from "node:assert/strict";
import { enact } from "../../lib/rehearsal/aftermath";
import { directedPaths, impact, validateBeats, type DirectorBeat } from "../../lib/rehearsal/director-beats";
import type { Actor, Seed } from "../../lib/rehearsal/types";
import { watchTimeline } from "../../lib/rehearsal/watch";
import { findings } from "../../lib/rehearsal/writer-packet";

function cast(name: string, threshold: number): Actor {
  return {
    id: name, name, role: "supporting", stress: 0, happiness: 0, restStress: 0, restHappiness: 0,
    rate: 0, threshold, scored: false, views: [],
    concerns: [{ id: name, title: "Trace the error", kind: "Fear", test: "Check the records", intensity: 80, fade: 0 }],
  };
}
function sample(): Seed {
  return { day: 1, actors: [cast("Lee", 20), cast("Sam", 45), cast("Max", 50)], anchor: null,
    today: "2026-12-19", exposures: [], regions: [], relationshipLearning: true };
}
const beat: DirectorBeat = { id: "beat", origin: "director", basis: "fiction", day: 2,
  text: "The tower goes dark.", actors: ["Lee"], intensity: 3 };
const rehearse = (seed: Seed) => enact(seed, { learning: true }).path;

test("A director beat changes the decision at the threshold. Removing it restores the original run.", () => {
  const seed = sample(), original = structuredClone(seed);
  const control = rehearse(seed);
  const inputs = { ...seed, directorBeats: [beat] };
  const result = rehearse(inputs);
  const other = (s: typeof result.steps[number]) => s.day < beat.day || s.actor !== "Lee";
  assert.deepEqual(result.steps.filter(other), control.steps.filter(other));
  const reaction = result.steps.find(s => s.actor === "Lee" && s.day === 2)!;
  assert.equal(reaction.stress, 21);
  assert.equal(reaction.happiness, -14);
  assert.ok(reaction.crossing);
  assert.equal(reaction.goal?.tactic, "pause");
  assert.equal(reaction.cue, undefined);
  assert.equal(reaction.recalled, undefined);
  const days = watchTimeline(inputs, result, control);
  const day = days[1].rows.find(r => r.actor === "Lee")!;
  assert.deepEqual(day.events, [beat]);
  assert.deepEqual(day.lessons, []);
  assert.ok(day.differences.includes("Stress 0"));
  assert.ok(days[2].rows.find(r => r.actor === "Lee")!.differences.length);
  assert.deepEqual(rehearse(seed), control);
  assert.deepEqual(seed, original);
});

test("A shared director event does not invent a conversation, common reaction or news report", () => {
  const base = sample();
  const seed = { ...base, directorBeats: [{ ...beat, actors: ["Sam", "Lee"] }] };
  const run = rehearse(seed);
  const [path] = directedPaths(run, seed);
  assert.equal(path.actor, "Sam");
  assert.deepEqual(path.followUps, [{ actor: "Lee", day: 2 }]);
  assert.equal(run.scenes.length, 0);
  assert.notEqual(run.steps.find(s => s.actor === "Sam" && s.day === 2)!.goal?.tactic, "pause");
  const packet = findings({ seed, run, withoutEvents: rehearse(base), sources: "both", plans: [],
    learning: true, backfill: false }, path);
  assert.match(packet, /Director beats · fictional/);
  assert.match(packet, /Day 2 · Strong · The tower goes dark/);
  assert.match(packet, /Same day without director events · stress 0/);
  assert.match(packet, /Sam · private perspective/);
  assert.match(packet, /Lee · private perspective/);
  assert.doesNotMatch(packet, /Max|Next expectation|Report ·/);
});

test("Quiet moments remain selectable, onset displaces recovery and scores stay bounded", () => {
  const seed = sample();
  Object.assign(seed.actors[0], { concerns: [], rate: 100, stress: 98, happiness: -95 });
  seed.directorBeats = [beat];
  const run = rehearse(seed);
  const step = run.steps.find(s => s.actor === "Lee" && s.day === 2)!;
  assert.deepEqual([step.stress, step.happiness], [100, -100]);
  assert.equal(step.goal, undefined);
  assert.equal(directedPaths(run, seed)[0].day, 2);
  assert.deepEqual([impact(1).stress, impact(2).stress, impact(3).stress], [7, 14, 21]);
});

test("Rejects out-of-window, forged, duplicate and overlapping inputs and protects scored actors", () => {
  const seed = sample();
  seed.actors[0].scored = true;
  for (const change of [{ day: 1 }, { day: 31 }, { day: 1.5 }, { text: "  " }, { text: "x".repeat(601) },
    { origin: "news" }, { basis: "report" }, { intensity: 4 }, { actors: [] }, { actors: ["Other"] },
    { actors: ["Lee", "Lee"] }]) {
    assert.throws(() => rehearse({ ...seed, directorBeats: [{ ...beat, ...change } as DirectorBeat] }));
  }
  assert.ok(validateBeats(seed, [beat, { ...beat, id: "second" }]));
  assert.ok(validateBeats(seed, [beat, { ...beat, day: 3 }]));
  assert.equal(validateBeats(seed, [beat, { ...beat, id: "second", actors: ["Sam"] }]), "");
});

test("A reaction in an existing relationship carries only the observer’s actual lesson into the event path", () => {
  const seed = sample();
  seed.actors[0].views = [{ partner: "Sam", trust: 80 }];
  seed.directorBeats = [beat];
  const run = rehearse(seed);
  const packet = findings({ seed, run, sources: "both", plans: [], learning: true, backfill: false },
    directedPaths(run, seed)[0]);
  assert.match(packet, /Lee expected Sam/);
  assert.doesNotMatch(packet, /Sam expected Lee|Sam · private perspective|Max/);
  assert.equal(packet.match(/Lee · private perspective/g)?.length, 1);
});
