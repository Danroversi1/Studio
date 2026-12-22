import test from "node:test";
import assert from "node:assert/strict";
import { watchTimeline } from "../../lib/rehearsal/watch";
import { run } from "../../lib/rehearsal/engine";
import type { Actor, Run, Seed, Step } from "../../lib/rehearsal/types";

function person(id: string, name: string): Actor {
  return {
    id, name, role: "supporting", stress: 12, restStress: 5, happiness: 5, restHappiness: 10,
    rate: 20, threshold: 60, scored: false, views: [],
    concerns: [{ id, kind: "Fear", title: "Unverified claim", test: "Check the source", intensity: 80, fade: 0 }],
  };
}

function opening(): Seed {
  const a = person("a", "Ana");
  a.views.push({ partner: "b", trust: 65 });
  return {
    actors: [a, person("b", "Ben")], day: 4, anchor: null, today: "2026-01-01", regions: [], exposures: [],
  };
}

test("Watch follows story order and preserves the opening, trial and matched control", () => {
  const seed = opening();
  const path = run(seed);
  path.steps.reverse();
  const copy = structuredClone({ seed, path });
  const days = watchTimeline(seed, path, structuredClone(path));
  assert.equal(days.length, 30);
  assert.equal(days[0].day, 4);
  assert.equal(days[0].rows[0].before, 12);
  assert.equal(days[1].rows[0].before, days[0].rows[0].stress);
  assert.ok(days.every(d => d.rows.every(r => !r.differences.length)));
  assert.deepEqual({ seed, path }, copy);
});

test("Watch distinguishes the director’s premise, private plans and a performed action with its own reason", () => {
  const seed = opening();
  const baseline = run(seed);
  const path = structuredClone(baseline);
  const [a, b] = path.steps;
  a.stress = 60;
  a.crossing = true;
  a.directorBeats = [
    { id: "1", actors: ["a"], origin: "director", basis: "fiction", intensity: 3, day: 4, text: "A call comes in." },
    { id: "2", actors: ["b"], origin: "director", basis: "fiction", intensity: 1, day: 4, text: "Private." },
  ];
  const action = { request: "r", text: "Ana asks for another example.", why: "The first was unclear." };
  a.answer = { ...action, sender: "b", kind: "ask" };
  b.observations = [{ id: "x", actor: "a", day: 4, actionDay: 2, kind: "checked", request: "r", text: "Private." }];
  const [first, second] = watchTimeline(seed, path, baseline)[0].rows;
  assert.equal(first.action, action.text);
  assert.equal(first.reason, action.why);
  assert.equal(first.events.length, 1);
  assert.equal(first.events[0].text, "A call comes in.");
  assert.equal(first.important, true);
  assert.ok(first.differences.some(t => t.includes("plans to ask for evidence")));
  assert.ok(first.differences.includes("Stress " + baseline.steps[0].stress));
  assert.deepEqual(second.differences, []);
  assert.doesNotMatch(JSON.stringify(second), /Private|unclear/);
});

test("Trust starts from the observer’s own rating and follows each dated update without filling gaps", () => {
  const seed = opening();
  const path = run(seed);
  const change = (day: number, partner: string, trust: number | null): NonNullable<Step["viewChanges"]>[number] => ({
    partner, day, request: "r", kind: "waiting", why: "An answer is overdue.",
    view: { trust, respect: null, prompt: 0, late: 0, pressure: 0, waiting: 2 },
  });
  path.steps[0].viewChanges = [change(4, "b", 63), change(4, "b", 61)];
  path.steps[1].viewChanges = [change(4, "a", null)];
  path.steps[2].viewChanges = [change(5, "b", 63)];
  const [first, next] = watchTimeline(seed, path, path);
  assert.deepEqual(first.rows[0].ratings.map(r => [r.before, r.after]), [[65, 63], [63, 61]]);
  assert.equal(first.rows[0].ratings[0].name, "Ben");
  assert.deepEqual(first.rows[1].ratings, []);
  assert.deepEqual(next.rows[0].ratings.map(r => [r.before, r.after]), [[61, 63]]);
});

test("Only the observer gets a revised expectation and only on the encounter day", () => {
  const seed = opening();
  const baseline = run(seed);
  const path: Run = structuredClone(baseline);
  path.scenes.push({
    day: 5, left: "a", right: "b", repeat: false, thread: 0, cause: "A shared question.", question: "Agree?",
    readings: [{ observer: "a", target: "b", expected: "press", observed: "verify", nextExpected: "verify",
      basis: "An earlier guess.", update: "Expect a request for evidence next time." }],
  });
  const [before, during, after] = watchTimeline(seed, path, baseline);
  assert.equal(before.rows[0].lessons.length, 0);
  assert.match(during.rows[0].lessons[0], /Expect a request for evidence next time/);
  assert.equal(during.rows[1].lessons.length, 0);
  assert.equal(after.rows[0].lessons.length, 0);
});

test("Director events and subsequent differences stay separate from the character’s lessons", () => {
  const seed = opening();
  const baseline = run(seed);
  seed.directorBeats = [
    { id: "1", actors: ["a"], day: 6, origin: "director", basis: "fiction", intensity: 3, text: "A surprise call." },
  ];
  const days = watchTimeline(seed, run(seed), baseline);
  const [before, event, after] = days.slice(1, 4).map(d => d.rows[0]);
  assert.deepEqual(before.differences, []);
  assert.equal(event.events[0].text, "A surprise call.");
  assert.ok(event.important);
  assert.ok(event.differences.some(d => d.startsWith("Stress ")));
  assert.deepEqual(event.lessons, []);
  assert.deepEqual(event.learned, []);
  assert.deepEqual(days[2].rows[1].events, []);
  assert.deepEqual(after.events, []);
  assert.ok(after.differences.some(d => d.startsWith("Stress ")));
});
