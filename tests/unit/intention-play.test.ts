import assert from "node:assert/strict";
import { test } from "node:test";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { playInitiative } from "../../lib/rehearsal/initiative-play";
import { playIntentions } from "../../lib/rehearsal/intention-play";
import { counts, report, provenDelays } from "../../lib/rehearsal/intention-log";
import { evenings, compareCell } from "../../lib/rehearsal/intention-score";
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

test("the same ask and proposal that end v7 get one closing response in v8", () => {
  const w = example();
  const original = structuredClone(w);
  const old = playInitiative(w,false);
  const fixed = playIntentions(w,false,{},1);
  const on = playIntentions(w,true);
  assert.deepEqual(w, original);
  assert.deepEqual(old.acts.slice(0,2),fixed.acts);
  assert.deepEqual(fixed.acts.map(a => a.move),["ask","plan"]);
  assert.deepEqual(old.visits,[]);
  assert.deepEqual(fixed.replies.map(c => c.move),["accept"]);
  assert.deepEqual(fixed.visits.map(v => [v.day,v.act]),[[2,"attended"],[2,"attended"]]);
  assert.equal(counts(fixed).home1,1);
  assert.equal(counts(fixed).datesKept,1);
  assert.equal(fixed.updates.length,0);
  assert.deepEqual(on.log.map(l => l.event),["formed","formed","resolved","resolved"]);
  assert.deepEqual(on.updates.map(u => [u.day,u.source.move,u.outcome]),
    [[2,"ask","together"],[2,"plan","together"]]);
});

test("an accepted proposal can remain unsettled without teaching blame or imposing a new goal", () => {
  const w = example(true);
  const a = playIntentions(w,true,{},1);
  const view = report(w,a);
  assert.ok(a.replies.length > 1);
  assert.ok(view.dates.every(d => d.outcome === "unknown"));
  assert.ok(view.dates.every(d => d.checks.some(c => c.side === "hub" && c.reason === "different goal")));
  assert.equal(view.goals[0].named,0);
  assert.equal(view.goals[0].starts,0);
  assert.deepEqual(a.updates,[]);
  assert.deepEqual(a.receipts,[]);
  assert.equal(counts(a).datesKept,0);
  assert.ok(!JSON.stringify(view).match(/Lou|Ari|mine|threshold|stress|private-marker/));
});

test("a near-threshold requester can defer the concrete proposal", () => {
  const w = example();
  w.steps.find(s => s.actor === "Ari" && s.day === 1)!.stress = 55;
  const a = playIntentions(w,false);
  assert.equal(a.replies[0].move,"pause");
  assert.equal(a.replies[0].reason,"under strain");
  assert.ok(a.bookings.every(b => b.due !== 2));
  assert.ok(a.visits.every(v => v.day !== 2));
});

test("a last-day agreement remains pending and gives no evidence of attendance", () => {
  const w = example();
  w.openings[0].day = 60;
  const a = playIntentions(w,true);
  assert.equal(counts(a).accepted,1);
  assert.equal(counts(a).pending,1);
  assert.equal(counts(a).unknown,0);
  assert.deepEqual(a.visits,[]);
  assert.deepEqual(a.updates,[]);
  assert.equal(report(w,a).dates[0].outcome,"pending");
});

test("the first eligible turn can move through a block without moving the original deadline", () => {
  const w = example(true);
  const base = playIntentions(w,false);
  const used = base.log.filter(l => l.event === "used");
  assert.equal(used.length,2);
  const day = used[0].day;
  assert.ok(day > 2 && day < 15);
  const block = (from: number, to: number) => {
    for (const s of w.steps.filter(s => s.actor === "Lou" && s.day >= from && s.day <= to))
      s.turn = { kind: "respond", before: "", why: "private-marker" };
  };
  block(day,14);
  const last = playIntentions(w,false);
  assert.deepEqual(last.choices.filter(c => c.trial).map(c => [c.act.day,c.act.move]),[[15,"plan"],[15,"offer"]]);
  assert.equal(counts(last).used,2);
  assert.equal(counts(last).formed,2);
  assert.ok(!JSON.stringify(report(w,last)).includes("private-marker"));
  block(15,15);
  const late = playIntentions(w,false);
  assert.deepEqual(late.log.filter(l => l.event === "expired").map(l => l.day),[16,16]);
  assert.equal(counts(late).used,0);
  assert.ok(late.choices.some(c => c.act.day === 16));
  assert.ok(late.choices.every(c => !c.proposal));
});

test("experience can delay a call but neither a trial nor a displaced contact scores", () => {
  const w = example(true);
  const off = playIntentions(w,false), on = playIntentions(w,true);
  assert.deepEqual(on.log,off.log);
  const first = on.choices.filter(c => c.trial);
  assert.deepEqual(first.map(c => c.act.move),["plan","offer"]);
  assert.ok(first.every(c => !c.eligible && c.basis.intentDay === 1));
  const delays = provenDelays(w,off,on);
  assert.equal(delays.length,1);
  const {day,lessonDay,outcome} = delays[0];
  assert.equal(lessonDay,first[0].act.day);
  assert.equal(outcome,"vague");
  const later = on.acts.find(a => a.day > lessonDay)!;
  assert.ok(later.day > day);
  const omitted = playIntentions(w,true,{omit:keyOf(first[0].act)});
  assert.ok(omitted.acts.some(a => a.day === day));
  assert.equal(compareCell(w,off).pass,false);
  assert.equal(evenings(lessonDay,on,off,off,off).evening,false);
});

test("the later evening needs both speakers and restoration in each replay", () => {
  const off = playIntentions(example(true),false);
  const on = structuredClone(off);
  const reply = on.choices.find(c => c.act.day > 1 && !c.trial && c.act.role === "responder")!;
  const day = reply.act.day;
  reply.act.move = "pause";
  assert.equal(evenings(day-1,on,off,off,off).evening,true);
  assert.equal(evenings(day,on,off,off,off).evening,false);
  assert.equal(evenings(day-1,on,off,on,off).evening,false);
  assert.equal(evenings(day-1,on,off,off,on).evening,false);
  const alone = { ...on, acts:on.acts.filter(a => a !== reply.act) };
  assert.deepEqual(evenings(day-1,alone,off,off,off),{ evening:false, contact:true });
  reply.trial = true;
  assert.equal(evenings(day-1,on,off,off,off).evening,false);
});
