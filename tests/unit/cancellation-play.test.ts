import assert from "node:assert/strict";
import { test } from "node:test";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { playCancellations, reviewKey, type InitiativeWorld } from "../../lib/rehearsal/cancellation-play";
import { counts, provenDelays, provenProtection, report } from "../../lib/rehearsal/cancellation-log";
import { witnessed } from "../../lib/rehearsal/evening-evidence";
import { keyOf } from "../../lib/rehearsal/route-experience";
import type { Step } from "../../lib/rehearsal/types";

// Lou's work (0.70) narrowly outweighs an accepted date (0.68). Ari's
// concern stays active. Only Ari's daily goal names the other person.
function example(): InitiativeWorld {
  const seed = learningFixture(calendars[0]);
  const [lou,,ari] = seed.actors;
  const frame = seed.relationships!.frames.find(f => f.kind === "home")!;
  seed.actors = [lou,ari];
  seed.relationships!.frames = [frame];
  seed.exposures = [];
  seed.directorBeats = [];
  lou.concerns.push({ ...ari.concerns[0], id:"mine", intensity:36 });
  const steps: Step[] = [];
  for (const a of seed.actors) {
    a.stress = a.restStress;
    const c = a.concerns[0];
    for (let day = 1; day <= 60; day++) {
      steps.push({ day, actor:a.id, through:null, stress:a.stress, happiness:0,
        burden:0, response:"", shift:0, changed:false, crossing:false,
        goal:{ concern:c.id, kind:c.kind, intensity:c.intensity, aim:c.title,
          test:c.test, tactic:"plan", why:"", since:1, started:1, task:"",
          initiative:false, partners:a === ari ? [lou.id] : [] } });
    }
  }
  return { seed, steps, openings:[{ frame, day:1 }], objectives:[["time","date"],["mine","date"]] };
}

test("a cancellation resets contact and the recipient's setback delays a fresh crossing", () => {
  const w = example();
  const original = structuredClone(w);
  const off = playCancellations(w,false);
  const on = playCancellations(w,true);
  assert.deepEqual(w,original);
  assert.deepEqual(on.evenings.slice(0,2).map(witnessed),["moved","broken"]);
  assert.deepEqual(off.evenings.slice(0,2),on.evenings.slice(0,2));
  assert.deepEqual(off.updates,[]);
  const first = on.decisions.filter(d => d.day === 4);
  assert.equal(first.length,2);
  for (const d of first) {
    assert.deepEqual(d.contact,{ lastContact:3, relieved:false });
    assert.equal(d.reading.gap,1);
    assert.equal(d.crossed,undefined);
  }
  const next = on.decisions.find(d => d.decision === "reached")!;
  assert.equal(next.owner.actor,"Ari");
  assert.equal(next.day,21);
  assert.equal(next.crossed,next.day);
  assert.ok(next.reading.net >= next.reading.threshold);
  assert.deepEqual(provenDelays(w,off,on),[
    { day:12, kind:"home", lessonDay:3, outcome:"broken", next:21 },
  ]);
});

test("a private withdrawal creates neither a public reply nor a lesson for the sender", () => {
  const w = example();
  for (const s of w.steps) if (s.actor === "Ari" && s.day > 3) s.stress = 50;
  const a = playCancellations(w,true);
  const [pause] = a.choices.filter(c => !c.visible);
  assert.equal(pause.act.move,"pause");
  assert.equal(pause.basis.cancelled,3);
  assert.equal(counts(a).held,1);
  assert.equal(counts(a).initiated,0);
  assert.equal(counts(a).pendingResponse,1);
  assert.equal(a.acts.length,2);
  assert.deepEqual(a.updates.map(u => [u.source.actor,u.outcome]),[["Ari","broken"]]);
  assert.equal(report(w,a).responses[0].evidence,"none");
});

test("a separate plan is delivered once without a second meeting", () => {
  const w = example();
  w.deadlines = [{ actor:"Ari", concern:"edition", knownDay:20, dueDay:21 }];
  const a = playCancellations(w,true);
  assert.equal(counts(a).initiated,0);
  assert.equal(a.bookings.length,1);
  assert.deepEqual(a.acts.slice(2).map(x => [x.actor,x.day,x.move]),[["Ari",21,"pursue"]]);
  assert.equal(a.reactions[0].response?.reply,a.acts[2]);
  assert.deepEqual(a.updates.map(u => [u.source.actor,u.day,u.target,u.outcome]),[
    ["Ari",3,"route","broken"], ["Lou",21,"cancellation","apart"],
  ]);
});

test("only the witnessed return debit protects a later booking in both local replays", () => {
  const w = example();
  // No option to move the second booking to the day of Lou's deadline.
  w.deadlines = [{ actor:"Lou", concern:"safety", knownDay:22, dueDay:23 }];
  const a = playCancellations(w,true);
  assert.deepEqual(a.evenings.map(witnessed),["moved","broken","together"]);
  const [review] = a.reviews;
  const [cost] = review.credits;
  assert.equal(cost.source,a.reactions[0].source);
  assert.equal(cost.source.actor,"Lou");
  assert.equal(cost.day,a.reactions[0].response?.reply.day);
  assert.equal(cost.delta,-0.045);
  assert.deepEqual(provenProtection(w,a),[{
    day:22, booked:21, cancelled:3, receipt:21, outcome:"renewed", role:"responder",
    from:"cancel", to:"protect", delivered:"together", without:"broken",
  }]);
  for (const replay of [{ ignoreCost:reviewKey(review.plan,review.day) }, { omit:keyOf(cost.source) }]) {
    const restored = playCancellations(w,true,replay);
    assert.deepEqual(restored.bookings[1],a.bookings[1]);
    assert.deepEqual(restored.reactions[0],a.reactions[0]);
    assert.equal(witnessed(restored.evenings[2]),"broken");
    assert.deepEqual(provenProtection(w,restored),[]);
  }
});
