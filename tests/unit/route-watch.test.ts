import assert from "node:assert/strict";
import test from "node:test";
import { morningBrief } from "../../lib/rehearsal/morning";
import type { RouteNote } from "../../lib/rehearsal/route-watch";
import type { Actor, Run, Seed, Step } from "../../lib/rehearsal/types";
import { lessonTrail, watchTimeline } from "../../lib/rehearsal/watch";

const seed: Seed = {
  routeLearning: true, day: 1, anchor: null, today: "2026-01-01", regions: [], exposures: [],
  actors: ["Ari", "Bo", "Cy"].map((id): Actor => ({
    id, name: id, role: "supporting", stress: 0, happiness: 0, restStress: 0,
    restHappiness: 0, rate: 0, threshold: 60, scored: false, views: [], concerns: [],
  })),
};

function history(...notes: RouteNote[]): Run {
  return { scenes: [], steps: [1, 2, 3].flatMap(day => seed.actors.map(({ id }): Step => ({
    actor: id, day, through: null, stress: 0, happiness: 0, burden: 0, response: "",
    shift: 0, changed: false, crossing: false,
    ...(id === "Ari" && day === 2 && { routeNotes: notes }),
  }))) };
}

const together: RouteNote = { type: "attendance", day: 2, partner: "Bo", act: "together" };
const choice: RouteNote = { type: "choice", day: 2, partner: "Bo", proposed: "ask", chosen: "plan" };
const kept: RouteNote = { type: "outcome", day: 2, fromDay: 1, partner: "Bo", move: "plan",
  outcome: "together", delta: 0.2 };

test("an adjusted plan shows the two choices without claiming anyone acted or met", () => {
  const path = history(choice);
  const row = watchTimeline(seed, path, path)[1].rows[0];
  assert.match(row.action, /changed the plan from asking for clarification to proposing a time together/);
  assert.deepEqual(row.encounters, []);
  assert.ok(row.important);
  assert.deepEqual(lessonTrail(seed, path, 2), { carried: [], learned: [] });
  const brief = morningBrief(seed, path, 2);
  assert.match(brief.changes[0].lines[0], /changed the plan/);
  assert.doesNotMatch(JSON.stringify(brief), /spent|asked|proposed/);
});

test("attendance shows the later action and dates the lesson to the earlier choice", () => {
  const path = history(together, kept);
  const original = structuredClone(path);
  const [ari, bo] = watchTimeline(seed, path, path)[1].rows;
  assert.deepEqual(ari.encounters, ["Bo"]);
  assert.match(ari.action, /Ari and Bo spent the planned time together/);
  assert.match(ari.lessons[0], /Day 1 choice.*More inclined/);
  assert.deepEqual(bo.lessons, []);
  assert.ok(ari.important);
  const brief = morningBrief(seed, path, 2);
  assert.match(brief.question, /another evening/);
  assert.equal(brief.changes[0].lines[0], ari.action);
  assert.deepEqual(morningBrief(seed, path, 3).changes, []);
  assert.deepEqual(lessonTrail(seed, path, 2).learned, lessonTrail(seed, path, 3).carried);
  assert.deepEqual(path, original);
});

test("cancellation attributes the decision to its speaker and never invents an encounter", () => {
  for (const act of ["cancelled", "withdrawn"] as const) {
    const path = history({ ...together, act }, { ...kept, outcome: "broken", delta: -0.2 });
    const row = watchTimeline(seed, path, path)[1].rows[0];
    assert.equal(row.action, act === "cancelled" ? "Ari cancelled the plans with Bo." : "Bo cancelled the plans with Ari.");
    assert.deepEqual(row.encounters, []);
    assert.match(row.lessons[0], /cancelled.*Less inclined/);
    assert.match(morningBrief(seed, path, 2).question, /After the cancellation/);
  }
});

test("only the selected pair's earlier outcomes travel with a saved scene", () => {
  const path = history(kept,
    { ...kept, partner: "Cy", move: "test", outcome: "test-named" },
    { ...kept, day: 3, outcome: "silence" },
    { ...kept, fromDay: 3, outcome: "broken" });
  const packet = lessonTrail(seed, path, 3, new Set(["Bo", "Ari"]));
  assert.match(packet.carried[0], /Ari.*Day 2.*With Bo/);
  assert.equal(packet.carried.length, 1);
  assert.doesNotMatch(JSON.stringify(packet), /Cy|test|cancelled|No reply/);
  const peer = lessonTrail(seed, path, 3, new Set(["Ari", "Cy"]));
  assert.match(peer.carried[0], /With Cy.*test was proposed/);
  assert.doesNotMatch(JSON.stringify(peer), /Bo|together/);
  assert.equal(lessonTrail(seed, path, 1).learned.length, 0);
});

test("a run without the feature keeps legacy Watch, morning and lesson output", () => {
  const old = { ...seed };
  delete old.routeLearning;
  const notes = history(together, kept, choice), empty = history();
  assert.deepEqual(watchTimeline(old, notes, notes), watchTimeline(old, empty, empty));
  assert.deepEqual(morningBrief(old, notes, 2), morningBrief(old, empty, 2));
  assert.deepEqual(lessonTrail(old, notes, 2), lessonTrail(old, empty, 2));
});
