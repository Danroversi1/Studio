import assert from "node:assert/strict";
import { test } from "node:test";
import { playExploration } from "../../lib/rehearsal/exploration-play";
import { compareCell } from "../../lib/rehearsal/exploration-score";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { keyOf } from "../../lib/rehearsal/route-experience";
import type { World } from "../../lib/rehearsal/route-play";
import type { Role } from "../../lib/rehearsal/route-policy";
import type { Step } from "../../lib/rehearsal/types";

// Synthetic home agendas only. No private starting data or benchmark calendar.
function home(pressure?: Role, number = 0): World {
  const seed = learningFixture(calendars[0]);
  seed.exposures = [];
  seed.directorBeats = [];
  const [lou,,ari] = seed.actors;
  seed.actors = [lou, ari];
  const frame = seed.relationships!.frames.find(f => f.kind === "home")!;
  seed.relationships!.frames = [frame];
  frame.hub = lou.id = "Lou-" + number;
  frame.other = ari.id = "Ari-" + number;
  ari.concerns.length = 1;
  lou.concerns = [{ ...ari.concerns[0], id: "mine" }];
  if (pressure === "initiator") lou.restStress = 55; // Lou consistently defers.
  const steps: Step[] = [];
  for (const day of [1, 2, 4, 8]) for (const actor of seed.actors) {
    const role = actor === ari ? "initiator" : "responder";
    // Skip the scripted return to isolate the pressure channel. A later
    // eligible meeting must never consume a proposal missed on day two.
    const stress = pressure && day === 2 ? actor.threshold :
      day === 4 && role === pressure ? 49 : actor.restStress;
    steps.push({ day, actor: actor.id, through: null, stress, happiness: 0,
      burden: 0, response: "", shift: 0, changed: false, crossing: false,
      goal: { concern: actor.concerns[0].id, kind: "Aspiration", intensity: 70, aim: "Time",
        test: "Agree on a date.", tactic: "plan", why: "", since: 1, started: 1, task: "",
        initiative: actor === ari, partners: [actor === ari ? lou.id : ari.id] } });
  }
  return { seed, steps, openings: [{ frame, day: 1 }], objectives: [["time","date"],["mine","date"]] };
}

type Arm = ReturnType<typeof playExploration>;
function opportunity(arm: Arm, day: number, role: Role) {
  const c = arm.choices.find(x => x.act.day === day && x.act.role === role);
  assert.ok(c);
  return c;
}

// Vary only invented identities in the test. Use the real deterministic
// draw and stress ceiling. Never override the probability or select by reward.
function pressureCase(role: Role) {
  for (let i = 0; i < 512; i++) {
    const w = home(role, i);
    const off = playExploration(w, false);
    if (!opportunity(off, 4, role).lapse) continue;
    const on = playExploration(w, true);
    for (const arm of [off, on]) {
      const c = opportunity(arm, 4, role);
      assert.ok(c.chance > 0 && c.chance <= 0.1);
      assert.equal(c.lapse, c.act.move);
      assert.ok(c.visible && !c.eligible && arm.acts.includes(c.act));
      assert.ok(arm.choices.every(x => !x.proposal));
    }
    assert.equal(off.updates.length, 0);
    assert.ok(compareCell(w, off).traces.every(t => t.day !== 4));
    return { w, off, on };
  }
  assert.fail("Expected a deterministic pressure lapse among synthetic actors");
}

test("recorded proposals match across arms and are excluded from scored switches", () => {
  const w = home();
  const off = playExploration(w, false), on = playExploration(w, true);
  const proposals = (arm: Arm) => arm.choices.filter(c => c.proposal)
    .map(c => [keyOf(c.act), c.proposal, c.act.move, c.eligible, c.lapse]);
  assert.deepEqual(proposals(on), proposals(off));
  assert.deepEqual(proposals(off).map(row => row.slice(1)),
    [["plan","plan",false,undefined], ["offer","offer",false,undefined]]);
  assert.ok(compareCell(w, off).traces.every(t => t.day !== 2));
});

test("a visible lapse earns only its observed consequence and can change a later score", () => {
  const { w, off, on } = pressureCase("initiator");
  const slipped = opportunity(on, 4, "initiator");
  assert.equal(slipped.act.move, "plan");
  const source = keyOf(slipped.act);
  const updates = on.updates.filter(u => keyOf(u.source) === source);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].outcome, "postponed");
  assert.ok(updates[0].delta < 0);
  const minus = playExploration(w, true, { omit: source });
  const later = opportunity(on, 8, "initiator"), without = opportunity(minus, 8, "initiator");
  assert.deepEqual(without.before, later.before);
  assert.deepEqual(without.evidence, later.evidence);
  assert.ok(later.ranked.plan < without.ranked.plan);
  assert.equal(later.ranked.ask, without.ranked.ask);
  for (const arm of [off, minus]) {
    assert.deepEqual(opportunity(arm, 4, "initiator").act, slipped.act);
    assert.ok(arm.receipts.some(r => keyOf(r.source) === source && r.outcome === "postponed"));
  }
});

test("a responder's lapse gets a later receipt only when the partner actually returns", () => {
  const { w, on } = pressureCase("responder");
  const slipped = opportunity(on, 4, "responder");
  assert.equal(slipped.act.move, "offer");
  const source = keyOf(slipped.act);
  const updates = on.updates.filter(u => keyOf(u.source) === source);
  assert.equal(updates.length, 1);
  assert.deepEqual([updates[0].day, updates[0].outcome], [8, "vague"]);
  assert.ok(updates[0].delta < 0);
  assert.ok(!opportunity(on, 8, "responder").evidence.some(r => keyOf(r.source) === source));
  for (const step of w.steps) if (step.day === 8) step.stress = 60;
  const blocked = playExploration(w, true);
  assert.deepEqual(opportunity(blocked, 4, "responder").act, slipped.act);
  assert.ok(!blocked.receipts.some(r => keyOf(r.source) === source));
  assert.ok(!blocked.updates.some(u => keyOf(u.source) === source));
});
