import test from "node:test";
import assert from "node:assert/strict";
import { storyChoices } from "../../lib/rehearsal/choices";
import { run } from "../../lib/rehearsal/engine";
import type { Actor, Seed } from "../../lib/rehearsal/types";

function person(id: string, partner?: string): Actor {
  return {
    id,
    name: id,
    role: "supporting",
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    rate: 25,
    threshold: 60,
    scored: false,
    views: partner ? [{ partner, trust: 70 }] : [],
    concerns: [
      {
        id,
        title: "Settle " + id + "’s question",
        kind: partner ? "Aspiration" : "Fear",
        test: "Get an independent answer",
        intensity: 80,
        fade: 0,
        commitment: "Hidden detail",
      },
    ],
  };
}
function prepare(...actors: Actor[]): Seed {
  return { actors, anchor: null, today: "2026-12-19", day: 4, exposures: [], regions: [] };
}

test("A quiet month, a fading goal or an ungrounded score need no directing", () => {
  const a = person("A");
  a.concerns[0].fade = 80;
  a.restStress = 90;
  const trial = run(prepare(a));
  assert(trial.steps.some((s) => s.changed));
  assert(trial.steps.some((s) => s.crossing));
  assert.deepEqual(storyChoices(trial, [a]), { shortlist: [], more: [] });
  assert.equal(storyChoices(run(prepare(person("B"))), [person("B")]).shortlist.length, 0);
});

test("Two genuine demands on one person survive, follow-ups stay with the right demand", () => {
  const seed = prepare(person("A", "B"), person("B"), person("C", "B"));
  const trial = run(seed);
  const before = structuredClone(trial);
  const { shortlist, more } = storyChoices(trial, seed.actors);
  assert.deepEqual(trial, before);
  assert.deepEqual(
    shortlist.map((c) => c.stakes.map((s) => s.name)),
    [
      ["A", "B"],
      ["B", "C"],
    ],
  );
  assert.deepEqual(
    shortlist.map((c) => c.followUps.map((m) => [m.day, m.scene?.left, m.scene?.right])),
    [[[5, "A", "B"]], [[5, "B", "C"]]],
  );
  assert.match(shortlist[0].question, /Does B give A an answer/);
  assert.equal(shortlist[0].stakes[1].aim, "Settle B’s question");
  assert(!JSON.stringify(shortlist).includes("Hidden detail"));
  assert.equal(more.length, 0);
});

test("Later changes do not rewrite the opening dilemma, even with the same pair", () => {
  const a = person("A", "B"),
    b = person("B");
  a.concerns[0].fade = 4;
  a.restStress = 65; // A crosses the threshold only after the new goal takes over.
  a.concerns.push({ ...a.concerns[0], id: "second", title: "A new decision", intensity: 70, fade: 0 });
  const trial = run(prepare(a, b));
  const { shortlist } = storyChoices(trial, [a, b]);
  assert.equal(shortlist.length, 2);
  assert.equal(shortlist[0].day, 4);
  assert.equal(shortlist[0].stakes[0].aim, "Settle A’s question");
  assert.equal(shortlist[1].stakes[0].aim, "A new decision");
  for (const c of shortlist) {
    assert(c.followUps.length);
    assert(c.followUps.every((m) => m.scene?.thread === c.scene?.thread && m.day > c.day));
  }
});

test("A solo breaking point is playable once, a crossing in a scene stays in that scene", () => {
  const a = person("A");
  a.rate = 100;
  a.restStress = 65;
  const alone = storyChoices(run(prepare(a)), [a]).shortlist;
  assert.equal(alone.length, 1);
  assert.equal(alone[0].scene, undefined);
  assert.match(alone[0].question, /A walk away/);
  const b = person("B", "A");
  const together = storyChoices(run(prepare(a, b)), [a, b]).shortlist;
  assert.equal(together.length, 1);
  assert(together[0].scene);
});

test("Only five invitations are visible by default, and the rest remain available in order", () => {
  const cast = Array.from("ABCDEFG").map((id) => ({ ...person(id), rate: 100, restStress: 65 }));
  const trial = run(prepare(...cast));
  const before = storyChoices(trial, cast);
  assert.deepEqual(
    before.shortlist.map((c) => c.actor),
    Array.from("ABCDE"),
  );
  assert.deepEqual(
    before.more.map((c) => c.actor),
    ["F", "G"],
  );
  assert.deepEqual(before, storyChoices(run(prepare(...cast.reverse())), cast));
});

test("A stronger late choice can displace an early one without losing chronological order", () => {
  const cast = Array.from("ABCDEFG").map((id, i) => {
    const a = person(id);
    a.rate = 100;
    a.restStress = 65;
    a.concerns[0].intensity = i === 5 ? 99 : 40 + i;
    return a;
  });
  const trial = run(prepare(...cast));
  // The later actor is already in the timeline. Change only the day of their crossing.
  for (const s of trial.steps) if (s.actor === "F") s.crossing = s.day === 24;
  const { shortlist, more } = storyChoices(trial, cast);
  assert.deepEqual(
    shortlist.map((c) => [c.actor, c.day]),
    [
      ["C", 4],
      ["D", 4],
      ["E", 4],
      ["G", 4],
      ["F", 24],
    ],
  );
  assert.deepEqual(
    more.map((c) => c.actor),
    ["A", "B"],
  );
});
