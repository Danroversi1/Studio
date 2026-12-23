import assert from "node:assert/strict";
import { test } from "node:test";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { playCommitments } from "../../lib/rehearsal/evening-play";
import { playIntentions } from "../../lib/rehearsal/intention-play";
import { counts, report } from "../../lib/rehearsal/evening-log";
import { evenings } from "../../lib/rehearsal/evening-score";
import { keyOf } from "../../lib/rehearsal/route-experience";
import type { World } from "../../lib/rehearsal/route-play";
import type { Step } from "../../lib/rehearsal/types";

// One invitation. Either both protect the evening or one participant has a
// competing priority after the exchange. Neither knows tomorrow's agenda.
function example(competing = false): World {
  const seed = learningFixture(calendars[0]);
  const [lou,,ari] = seed.actors;
  const frame = seed.relationships!.frames.find(f => f.kind === "home")!;
  seed.exposures = [];
  seed.directorBeats = [];
  seed.relationships!.frames = [frame];
  seed.actors = [lou,ari];
  ari.concerns.length = 1;
  lou.concerns.push({ ...ari.concerns[0], id: "mine", intensity: 5 });
  const steps: Step[] = [];
  for (const a of seed.actors) {
    a.stress = a.restStress;
    for (let day = 1; day <= 60; day++) {
      const work = competing && a === lou;
      const c = a.concerns[work ? 0 : a.concerns.length - 1];
      steps.push({ day, actor: a.id, through: null, stress: a.restStress, happiness: 0,
        burden: 0, response: "", shift: 0, changed: false, crossing: false,
        goal: { concern: c.id, kind: c.kind, intensity: c.intensity, aim: c.title,
          test: c.test, tactic: "plan", why: "", since: 1, started: 1, task: "",
          initiative: false, partners: work ? [] : [a === ari ? lou.id : ari.id] } });
    }
  }
  return { seed, steps, openings: [{frame, day:1}], objectives: [["time","date"],["mine","date"]] };
}

function onDay(w: World, actor: string, day: number) {
  return w.steps.find(s => s.actor === actor && s.day === day)!;
}

test("an accepted evening gives the partner standing even without a name in today's winning goal", () => {
  const w = example(true);
  // An uncommitted rival that used to block attendance still wins the agenda.
  for (const s of w.steps.filter(s => s.actor === "Lou")) s.goal!.intensity = 50;
  w.seed.actors[0].concerns[0].intensity = 50;
  const original = structuredClone(w);
  const before = playIntentions(w,false);
  const after = playCommitments(w,false);
  assert.deepEqual(w,original);
  assert.deepEqual(before.acts.slice(0,2),after.acts);
  assert.equal(before.checks.find(c => c.actor === "Lou")!.reason,"different goal");
  assert.equal(counts(after).datesKept,1);
  assert.deepEqual(after.visits.map(v => [v.day,v.act]),[[2,"attended"],[2,"attended"]]);
  assert.deepEqual(onDay(w,"Lou",2).goal!.partners,[]);
  assert.deepEqual(after.updates,[]);
  assert.equal(after.log.filter(l => l.event === "resolved").length,2);
});

test("a genuine change of date can end in attendance or cancellation with identical prior evidence", () => {
  const conflict = example(true);
  const clears = structuredClone(conflict);
  onDay(clears,"Lou",3).goal = onDay(example(),"Lou",3).goal;
  const kept = playCommitments(clears,true);
  const cancelled = playCommitments(conflict,true);
  assert.deepEqual(kept.evenings[0],cancelled.evenings[0]);
  for (const a of [kept,cancelled]) {
    assert.equal(counts(a).home1,1);
    assert.equal(counts(a).moved,1);
    assert.equal(a.bookings.length,1);
    assert.deepEqual(a.evenings.map(e => e.day),[2,3]);
    assert.deepEqual(a.evenings[0].notices.map(n => [n.act,n.from,n.to]),
      [["proposed","Lou","Ari"],["agreed","Ari","Lou"]]);
    assert.ok(a.evenings[0].notices.every(n => "next" in n && n.next === 3));
    assert.equal(a.receipts.length,2);
    assert.ok(a.receipts.every(r => r.day === 3 && a.acts.includes(r.source)));
    assert.deepEqual(a.updates.map(u => u.source.move),["ask","plan"]);
    assert.ok(a.visits.every(v => v.day === 3));
    assert.ok(a.log.filter(l => l.event === "resolved").every(l => l.day === 3));
  }
  assert.equal(counts(kept).movedKept,1);
  assert.ok(kept.updates.every(u => u.delta > 0));
  assert.equal(counts(cancelled).movedCancelled,1);
  assert.ok(cancelled.updates.every(u => u.delta < 0));
  assert.deepEqual(cancelled.evenings[1].notices.map(n => [n.act,n.from,n.to]),[["cancelled","Lou","Ari"]]);
  const replay = playCommitments(conflict,true,{omit:keyOf(cancelled.acts[0])});
  assert.deepEqual(replay.receipts,cancelled.receipts);
  assert.equal(replay.updates[0].delta,0);
  assert.equal(replay.updates[1].delta,cancelled.updates[1].delta);
  assert.deepEqual(evenings(1,kept,cancelled,cancelled,cancelled),{ evening:false,contact:false });
});

test("a temporary conflict can move an evening without a different top goal", () => {
  const w = example();
  onDay(w,"Lou",2).turn = {kind:"respond",before:"private-marker",why:"private-marker"};
  const a = playCommitments(w,true);
  const trace = report(w,a);
  assert.equal(trace.dates[0].outcome,"together");
  assert.equal(trace.dates[0].due,3);
  assert.equal(trace.dates[0].attempts[0].decisions[1].reason,"a conflicting obligation");
  assert.equal(trace.evidence.length,2);
  assert.ok(!JSON.stringify(trace).match(/Lou|Ari|mine|private-marker|threshold|stress|intensity/));
});

test("a declined change does not earn blame or erase the following opportunities", () => {
  const w = example(true);
  w.seed.actors[1].concerns.push({ ...w.seed.actors[1].concerns[0],id:"another" });
  const deadline = { actor:"Ari", concern:"another", knownDay:2, dueDay:3 };
  const a = playCommitments({ ...w,deadlines:[deadline] },true);
  const first = report(w,a).dates[0];
  assert.equal(first.outcome,"unknown");
  assert.equal(first.moved,false);
  assert.equal(first.attempts[0].outcome,"declined");
  assert.ok(a.acts.some(x => x.day > 2));
  assert.ok(a.receipts.every(r => r.source.day > 1));
  const future = playCommitments({ ...w,deadlines:[{ ...deadline,knownDay:3 }] },true);
  assert.equal(future.evenings[0].notices[1].act,"agreed");
});

test("non-delivery blocks settlement and cannot teach a hidden refusal", () => {
  const w = example();
  onDay(w,"Ari",2).stress = w.seed.actors[1].threshold;
  const a = playCommitments(w,true);
  assert.deepEqual(a.evenings[0].notices,[]);
  assert.equal(report(w,a).dates[0].outcome,"unknown");
  assert.ok(a.receipts.every(r => r.source.day > 1));
  assert.ok(a.visits.every(v => v.day > 2));
});

test("the original booking and a moved booking can independently run past day 60", () => {
  for (const day of [59,60]) {
    const w = example(true);
    w.openings[0].day = day;
    const a = playCommitments(w,true);
    assert.equal(a.evenings.length,60-day);
    assert.equal(counts(a).moved,60-day);
    assert.equal(counts(a).pending,1);
    assert.equal(counts(a).unknown,0);
    assert.equal(report(w,a).dates[0].due,61);
    assert.deepEqual(a.receipts,[]);
    assert.deepEqual(a.updates,[]);
  }
});
