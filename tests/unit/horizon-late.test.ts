import assert from "node:assert/strict";
import { test } from "node:test";
import { playExploration } from "../../lib/rehearsal/horizon-play";
import { evenings } from "../../lib/rehearsal/horizon-score";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import type { World } from "../../lib/rehearsal/route-play";
import type { Step } from "../../lib/rehearsal/types";

// Invented agendas isolate the horizon boundary. Neither the opening date
// here nor any actor in this example supplies an input to the benchmark.
function home(first: number): World {
  const seed = learningFixture(calendars[0]);
  const [lou,,ari] = seed.actors;
  const frame = seed.relationships!.frames.find(f => f.kind === "home")!;
  seed.exposures = [];
  seed.directorBeats = [];
  seed.relationships!.frames = [frame];
  seed.actors = [lou, ari];
  ari.concerns.length = 1;
  lou.concerns = [{ ...ari.concerns[0], id: "mine" }];
  const steps: Step[] = [];
  for (let day = 1; day <= 60; day++) for (const a of seed.actors) {
    steps.push({ day, actor: a.id, through: null, stress: a.restStress, happiness: 0,
      burden: 0, response: "", shift: 0, changed: false, crossing: false,
      goal: { concern: a.concerns[0].id, kind: "Aspiration", intensity: 70, aim: "Time",
        test: "Agree on a date.", tactic: "plan", why: "", since: 1, started: 1, task: "",
        initiative: a === ari, partners: [a === ari ? lou.id : ari.id] } });
  }
  return { seed, steps, openings: [{ day: first, frame }], objectives: [["time","date"],["mine","date"]] };
}

test("the horizon permits late openings and honors the original return windows exactly once", () => {
  for (const first of [1, 30, 31, 53, 54, 60]) {
    const arm = playExploration(home(first), false);
    const days = arm.acts.filter(a => a.role === "initiator").map(a => a.day);
    assert.deepEqual(days, [0, 1, 3, 7].map(offset => first + offset).filter(day => day <= 60));
    assert.ok(arm.choices.every(c => c.act.day <= 60));
    assert.ok(arm.choices.filter(c => c.proposal).every(c => c.act.day === first + 1));
  }
});

test("a witnessed day-30 setback survives into the first free choice after day 30", () => {
  const w = home(29);
  const on = playExploration(w, true), off = playExploration(w, false);
  const pick = (arm: typeof on) => arm.choices.find(c => c.act.day === 32 && c.act.role === "initiator")!;
  const later = pick(on);
  assert.equal(later.cold, false);
  assert.equal(later.before.plan, 2 / 7);
  assert.equal(later.before.ask, 2 / 7);
  assert.deepEqual(later.before, pick(off).before);
  assert.deepEqual(later.evidence, pick(off).evidence);
  assert.deepEqual(later.evidence.map(e => [e.source.day, e.day, e.outcome]), [[30, 30, "vague"]]);
  assert.ok(later.ranked.plan < pick(off).ranked.plan);
  assert.equal(off.updates.length, 0);
});

test("a booking on day 30 or 59 can settle the next evening, while day 60 cannot borrow day 61", () => {
  for (const booking of [30, 59, 60]) {
    const w = home(booking - 1);
    // A competing task blocks the responder's recorded first try. Their
    // established plan now coincides with the visitor's proposed time.
    const reply = w.steps.find(s => s.day === booking && s.actor === w.openings[0].frame.hub)!;
    reply.turn = { kind: "respond", before: "Time", why: "A previous request is due." };
    const on = playExploration(w, true);
    assert.deepEqual(on.acts.filter(a => a.day === booking).map(a => a.move), ["plan", "plan"]);
    const dates = booking === 60 ? [] : [booking + 1, booking + 1];
    assert.deepEqual(on.visits.map(v => v.day), dates);
    assert.deepEqual(on.receipts.filter(r => r.outcome === "together").map(r => r.day), dates);
    assert.deepEqual(on.updates.filter(u => u.delta > 0).map(u => u.day), dates);
  }
});

test("the later-evening comparison reaches day 60 and requires both replays to restore it", () => {
  const off = playExploration(home(53), false);
  const changed = structuredClone(off);
  const reply = changed.acts.find(a => a.day === 60 && a.role === "responder")!;
  reply.move = reply.move === "ask" ? "plan" : "ask";
  assert.equal(evenings(59, changed, off, off, off).evening, true);
  assert.equal(evenings(60, changed, off, off, off).evening, false);
  assert.equal(evenings(59, changed, off, changed, off).evening, false);
  assert.equal(evenings(59, changed, off, off, changed).evening, false);
});
