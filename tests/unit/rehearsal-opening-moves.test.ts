import test from "node:test";
import assert from "node:assert/strict";
import { rehearseDay, type DailyResult } from "../../lib/rehearsal/daily";
import { run } from "../../lib/rehearsal/engine";
import { openingMove, openingPolicy } from "../../lib/rehearsal/opening-moves";
import type { Actor, Seed, Tactic } from "../../lib/rehearsal/types";

function actor(id: string, title: string, test: string, kind: "Fear" | "Aspiration" = "Aspiration"): Actor {
  return {
    id, name: id, role: "supporting", stress: 0, happiness: 0, restStress: 0, restHappiness: 0,
    rate: 0, threshold: 65, scored: false, views: [],
    concerns: [{id: id + "-aim", title, test, kind, intensity: 75, fade: 0}],
  };
}
function setup(day = 1): Seed {
  const actors = [
    actor("Rae", "Could we have missed something?", "Trace the evidence to its source.", "Fear"),
    actor("Kai", "Find a test that could prove Rae wrong", "Identify what would change both minds."),
    actor("Pax", "Make a plan with Rae for our future", "Pick a weekend together and follow through."),
  ];
  return { actors, day, today: "2026-01-0" + day, anchor: "2026-01-01", exposures: [], regions: [],
    intentPolicy: openingPolicy("film",1,actors,[]) };
}
function next(s: Seed, previous: DailyResult | null = null) {
  return rehearseDay({
    project: "film", generation:"one", run_date:s.today, id:"d"+s.day, day:s.day, opening:1,
    parent_id: previous?.id ?? null, beat_version:0,
  },s,{version:0,beats:[]},previous);
}

test("Same concern kind can produce a test and a personal request, with matching scenes and lessons", () => {
  const seed = setup();
  const first = next(seed);
  const by = (id:string) => first.run.steps.find(s => s.actor === id)?.goal?.tactic;
  assert.equal(by("Kai"),"probe");
  assert.equal(by("Pax"),"plan");
  assert.equal(by("Rae"),"verify");
  assert.equal(first.run.scenes.length,2);
  assert.ok(first.run.scenes.some(s => s.question.includes("change their own mind")));
  assert.ok(first.run.scenes.some(s => s.question.includes("date they can both keep")));
  assert.match(first.summary.actions.join(" "),/Kai chose to ask what evidence/);
  assert.match(first.summary.actions.join(" "),/Pax chose to ask for a shared commitment/);
  assert.doesNotMatch(JSON.stringify(first.summary),/press(ed)? for a decision/);
  const second = next(setup(2), first);
  assert.deepEqual(second.summary.carried.sort(),first.summary.learned.sort());
  for (const a of seed.actors) a.concerns[0].kind = a.concerns[0].kind === "Fear" ? "Aspiration" : "Fear";
  assert.deepEqual(next(seed).summary.actions,first.summary.actions);
});

test("New urgency cannot manufacture decision rights or redirect a personal request to a bystander", () => {
  for (const reading of ["threat","opportunity"] as const) {
    const s = setup();
    const witness = actor("Jo","Protect a record","Check the original source.");
    s.actors.push(witness);
    s.actors[1].views.push({partner:witness.id, trust:99});
    s.directorBeats=[{id:"b",origin:"director",basis:"fiction",day:1,actors:["Kai"],intensity:2,
      text:"A new deadline",links:[{actor:"Kai",concern:"Kai-aim",reading,detail:"Press Jo for a decision."}]}];
    const path = run(s);
    assert.ok(path.steps.filter(r => r.actor==="Kai").every(r => r.goal?.tactic==="probe"));
    assert.ok(!path.scenes.some(r => r.readings.some(v => v.target==="Kai" && v.observer==="Jo")));
    assert.ok(!JSON.stringify(path.steps.filter(r=>r.actor==="Jo")).includes("Press Jo"));
  }
});

test("An approved approach is scoped to a current character, concern, project and opening day", () => {
  const s = setup();
  const row = {project_id:"film", character_id:"Kai",day:1,
    moves: {"Kai-aim":"consult","Pax-aim":"press",gone:"press"} as Record<string,Tactic>,
    knowledge:"secret",rules:"private"};
  s.intentPolicy = openingPolicy("film",1,s.actors,[
    {...row, day:2}, {...row,project_id:"other"},{...row,character_id:"absent"},row,
  ]);
  assert.deepEqual(s.intentPolicy,{version:1,moves:[{actor:"Kai",concern:"Kai-aim",tactic:"consult"}]});
  const first = next(s);
  assert.match(first.summary.actions.join(" "),/Kai chose to ask for help/);
  const resumed = next(setup(2),first);
  assert.deepEqual(resumed.seed.intentPolicy,first.seed.intentPolicy);
  assert.deepEqual(resumed.run.steps.filter(r => r.day===1),first.run.steps);
  s.actors[1].stress = 95;
  assert.equal(next(s).run.steps.find(r=>r.actor==="Kai")?.goal?.tactic,"pause");
});

test("Old untagged rehearsals keep the original decisions across a deploy", () => {
  const old = setup();
  delete old.intentPolicy;
  const first = next(old);
  assert.match(first.summary.actions.join(" "),/Kai chose to press for a decision/);
  const resumed = next(setup(2),first);
  assert.equal(resumed.seed.intentPolicy,undefined);
  assert.equal(resumed.summary.note,undefined);
  assert.deepEqual(resumed.run.steps.filter(r=>r.day===1),first.run.steps);
  assert.deepEqual(resumed.summary.carried.sort(),first.summary.learned.sort());
});

test("An ambiguous or missing partner cannot be addressed through an override", () => {
  for (const move of ["probe","plan","press"] as const) {
    for (const partners of [[],["a","b"]])
      assert.equal(openingMove({title:"A promise",test:"Set a date together"},partners,move).tactic,"pause");
  }
  assert.equal(openingMove({title:"A goal",test:"Unknown"},[]).tactic,"pause");
  assert.equal(openingMove({title:"A goal",test:"Unknown"},["Rae"],"press").tactic,"press");
  const s = setup();
  s.actors[0].concerns[0].title="Meet with Pax about our future";
  s.actors[0].concerns[0].test="Follow through together.";
  const first=next(s);
  assert.ok(first.summary.actions.some(a=>a.includes("Kai plans to ask")));
  assert.ok(!first.summary.learned.some(a=>a.includes("Kai")));
});
