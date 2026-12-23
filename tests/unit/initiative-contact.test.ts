import assert from "node:assert/strict";
import { test } from "node:test";
import { activity, meetings, provenDelays, reasons } from "../../lib/rehearsal/initiative-log";
import { compareCell, evenings } from "../../lib/rehearsal/initiative-score";
import { playInitiative } from "../../lib/rehearsal/initiative-play";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import type { World } from "../../lib/rehearsal/route-play";
import type { Step } from "../../lib/rehearsal/types";

// These two synthetic agendas have no news, deadlines or scheduled returns.
// The first invitation is the same for both arms. Vary one person's own
// concern and temperament, keeping both agendas and the other person fixed.
function home(visitorIntensity = 1, hubIntensity = 1, threshold = 90): World {
  const seed = learningFixture(calendars[0]);
  const [lou,,ari] = seed.actors;
  const frame = seed.relationships!.frames.find(f => f.kind === "home")!;
  seed.exposures = [];
  seed.directorBeats = [];
  seed.relationships!.frames = [frame];
  seed.actors = [lou, ari];
  frame.policy.other.outlook = "open";
  ari.concerns = [{ ...ari.concerns[0], intensity: visitorIntensity }];
  lou.concerns = [{ ...ari.concerns[0], id: "mine", intensity: hubIntensity }];
  const steps: Step[] = [];
  for (const a of seed.actors) {
    a.threshold = threshold;
    a.stress = a.restStress;
    const c = a.concerns[0];
    for (let day = 1; day <= 60; day++) {
      steps.push({ day, actor: a.id, through: null, stress: a.restStress, happiness: 0,
        burden: 0, response: "", shift: 0, changed: false, crossing: false,
        goal: { concern: c.id, kind: c.kind, intensity: c.intensity, aim: c.title,
          test: c.test, tactic: "plan", why: "", since: 1, started: 1, task: "",
          initiative: false, partners: [a === ari ? lou.id : ari.id] } });
    }
  }
  return { seed, steps, openings: [{ frame, day: 1 }], objectives: [["time","date"],["mine","date"]] };
}

type Arm = ReturnType<typeof playInitiative>;
function calls(arm: Arm) {
  return arm.acts.filter(a => a.role === "initiator");
}

function noSilence(arm: Arm) {
  assert.ok(!arm.receipts.some(r => r.outcome === "silence"));
  assert.ok(!arm.updates.some(r => r.outcome === "silence"));
}

test("one opening does not manufacture repeat meetings when both concerns stay below threshold", () => {
  const w = home();
  const original = structuredClone(w);
  for (const learn of [false, true]) {
    const arm = playInitiative(w, learn);
    assert.deepEqual(calls(arm).map(a => a.day), [1]);
    assert.ok(arm.acts.every(a => a.day === 1));
    noSilence(arm);
  }
  assert.deepEqual(w, original);
});

test("a more urgent concern can reopen an exchange sooner under the same conditions", () => {
  const firstReturn = (intensity: number) => {
    const arm = playInitiative(home(intensity, 1, 40), false);
    const next = calls(arm).find(a => a.day > 1);
    assert.ok(next);
    assert.equal(next.actor, "Ari");
    assert.equal(next.concern, "time");
    assert.ok(arm.acts.some(a => a.day === next.day && a.actor === "Lou" && a.role === "responder"));
    return next.day;
  };
  assert.ok(firstReturn(100) < firstReturn(50));
});

test("competing tasks and explicit holds can prevent a meeting without inventing silence", () => {
  for (const reason of ["busy", "hold", "threshold"]) {
    const w = home(100, 1, 40);
    for (const s of w.steps.filter(s => s.day > 1)) {
      if (reason === "busy" && s.actor === "Lou")
        s.turn = { kind: "respond", before: "Time", why: "An earlier request needs an answer." };
      if (reason === "hold" && s.actor === "Ari") s.goal!.tactic = "pause";
      if (reason === "threshold" && s.actor === "Lou") s.stress = 40;
    }
    const arm = playInitiative(w, true);
    assert.deepEqual(calls(arm).map(a => a.day), [1], reason);
    noSilence(arm);
  }
});

test("private dread can prevent a return without creating evidence for the other person", () => {
  const quiet = home(100);
  quiet.openings[0].frame.policy.other.outlook = "strained";
  const arm = playInitiative(quiet, true);
  assert.deepEqual(calls(arm).map(a => a.day), [1]);
  assert.ok(calls(playInitiative(home(100), true)).some(a => a.day > 1));
  assert.ok(arm.receipts.every(r => r.day === 1));
  noSilence(arm);
});

test("a reverse call belongs to the hub's own winning concern and requires its named partner", () => {
  const w = home(1, 100, 40);
  const reverse = calls(playInitiative(w, false)).find(a => a.day > 1);
  assert.ok(reverse);
  assert.deepEqual([reverse.actor, reverse.partner, reverse.concern], ["Lou", "Ari", "mine"]);
  for (const mismatch of ["unnamed", "unrelated"]) {
    const changed = structuredClone(w);
    const hub = changed.seed.actors[0];
    hub.concerns.push({ ...hub.concerns[0], id: "another" });
    for (const step of changed.steps.filter(s => s.actor === hub.id && s.day > 1)) {
      if (mismatch === "unnamed") step.goal!.partners = [];
      else step.goal!.concern = "another";
    }
    const arm = playInitiative(changed, false);
    assert.ok(!calls(arm).some(a => a.actor === hub.id), mismatch);
    noSilence(arm);
  }
});

test("two motivated partners have at most one meeting in a day", () => {
  for (const learn of [false, true]) {
    const arm = playInitiative(home(100, 100, 40), learn);
    const days = calls(arm).map(a => a.day);
    assert.ok(days.length > 1);
    assert.equal(new Set(days).size, days.length);
    for (const day of days) {
      const played = arm.acts.filter(a => a.day === day);
      assert.equal(new Set(played.map(a => a.actor)).size, played.length);
    }
  }
});

test("a private setback delays contact with two independent restores and no staged silence", () => {
  const w = home(100,1,60);
  w.steps.find(s => s.day === 1 && s.actor === "Lou")!.stress = 55;
  const on = playInitiative(w,true), off = playInitiative(w,false);
  assert.equal(calls(off)[1].day,2);
  assert.ok(calls(on)[1].day > 2);
  assert.equal(on.decisions.find(d => d.day === 2 && d.owner.actor === "Ari")!.decision,"avoided");
  const proof = provenDelays(w,off,on);
  assert.deepEqual(proof, [{ day: 2, kind: "home", lessonDay: 1, outcome: "postponed" }]);
  assert.ok(activity(on).avoidedDays >= 1);
  assert.equal(compareCell(w,off).pass,false);
  assert.equal(on.choices.some(c => c.proposal),false);
  noSilence(on);
  noSilence(off);
});

test("a pending crossing waits for availability without manufacturing an extra meeting", () => {
  const w = home(100,1,40);
  const day = calls(playInitiative(w,false))[1].day;
  w.steps.find(s => s.day === day && s.actor === "Lou")!.turn =
    { kind: "respond", before: "Time", why: "An earlier letter is due." };
  const arm = playInitiative(w,false);
  assert.equal(calls(arm)[1].day,day+1);
  const event = arm.decisions.find(d => d.decision === "reached")!;
  assert.equal(event.crossed,day);
  assert.equal(activity(arm).blockedCrossings,1);
  assert.ok(reasons(w,arm).some(r => r.reason.includes("pending since day " + day)));
  assert.equal(meetings(arm).length,activity(arm).initiated + 1);
  assert.ok(!JSON.stringify(reasons(w,arm)).match(/Ari|Lou|mine|threshold/));
  noSilence(arm);
});

test("an explicit separate plan is not counted as a two-person exchange", () => {
  const w = home(100,1,40);
  const side = w.openings[0].frame.policy.other;
  side.behavior = "pursue";
  side.knowledge = "knows";
  const arm = playInitiative(w,true);
  assert.equal(arm.acts.length,1);
  assert.equal(activity(arm).openings,0);
  assert.equal(meetings(arm).length,0);
  assert.equal(activity(arm).datesKept,0);
});

test("only a later exchange restored by both replays counts, excluding extra contact and forced exploration", () => {
  const off = playInitiative(home(100, 1, 40), false);
  const on = structuredClone(off);
  const reply = on.choices.find(c => c.act.day > 1 && c.act.role === "responder")!;
  const day = reply.act.day;
  assert.ok(day > 1);
  reply.act.move = reply.act.move === "ask" ? "plan" : "ask";
  assert.ok(evenings(day - 1, on, off, off, off).evening);
  assert.equal(evenings(day, on, off, off, off).evening, false);
  assert.equal(evenings(day - 1, on, off, on, off).evening, false);
  assert.equal(evenings(day - 1, on, off, off, on).evening, false);
  const missed = { ...on, acts: on.acts.filter(a => a.day !== day) };
  assert.deepEqual(evenings(day - 1, missed, off, off, off), { contact: true, evening: false });
  reply.trial = true;
  assert.equal(evenings(day - 1, on, off, off, off).evening, false);
  reply.trial = false;
  reply.lapse = reply.act.move;
  assert.equal(evenings(day - 1, on, off, off, off).evening, false);
});
