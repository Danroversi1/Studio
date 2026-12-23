import assert from "node:assert/strict";
import { test } from "node:test";
import { enact } from "../../lib/rehearsal/aftermath";
import { days } from "../../lib/rehearsal/horizon-world";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { filing, schedule, verifyStudy } from "../../lib/rehearsal/resolution-lab";
import { finished, project } from "../../lib/rehearsal/resolution-world";
import type { Performance } from "../../lib/rehearsal/route-experience";
import type { World } from "../../lib/rehearsal/route-play";

function example(anchor = calendars[0]) {
  const seed = learningFixture(anchor);
  seed.directorBeats = [];
  seed.actors = seed.actors.slice(0,3);
  const [lou,,ari] = seed.actors;
  ari.concerns.length = 1;
  lou.concerns.push({ ...ari.concerns[0], id:"home", title:"Spend time with Ari", intensity:55 });
  const report = seed.exposures.find(e => e.actor === lou.id)!;
  seed.exposures = [report];
  const { path } = enact(structuredClone(seed), { learning:false, elapsedDays:days,
    audit:{ decisions:[], lessons:[] }, recordEncounter() {} });
  const w: World = { seed, steps:path.steps, openings:seed.relationships!.frames.map(frame => ({ frame,day:1 })),
    objectives:[["safety","independent"],["home","date"],["time","date"],["method","method"]] };
  const acts: Performance[] = [
    { day:report.day, actor:"Zed", partner:"Lou", concern:"method", kind:"research",
      role:"initiator", move:"offer", intensity:70, committed:false },
    { day:report.day, actor:"Lou", partner:"Zed", concern:"safety", kind:"research",
      role:"responder", move:"test", intensity:70, committed:false },
  ];
  const filed = filing(w,acts);
  assert.ok(filed);
  return { w,acts,filed };
}

test("a delivered comparison retires only the addressee's check after the receipt day", () => {
  const { w,acts,filed } = example();
  const study = schedule(w.seed,filed,"conclusive");
  const day = study.delivery!.day;
  const before = structuredClone({ w,study });
  const after = project(w,study);
  verifyStudy(after,acts,study);
  assert.deepEqual({ w,study },before);
  assert.deepEqual(after.seed,w.seed);
  assert.deepEqual(after.openings,w.openings);
  const prefix = (world:World) => world.steps.filter(s => s.day <= day);
  assert.deepEqual(prefix(after),prefix(w));
  const others = (world:World) => world.steps.filter(s => s.actor !== filed.actor);
  assert.deepEqual(others(after),others(w));
  assert.equal(finished(after,"Lou","safety",day),false);
  assert.equal(finished(after,"Lou","safety",day+1),true);
  assert.equal(finished(after,"Lou","home",day+1),false);
  assert.equal(finished(after,"Zed","safety",day+1),false);
  const lou = (world:World) => world.steps.filter(s => s.actor === "Lou");
  assert.ok(lou(w).every(s => s.goal?.concern === "safety"));
  const later = lou(after).filter(s => s.day > day);
  assert.equal(later.length,days-day);
  assert.ok(later.every(s => s.goal?.concern === "home" && s.burden === 0));
  assert.equal(later[0].turn?.kind,"replace");
  assert.equal(later[0].goal?.started,day+1);
  assert.deepEqual(later[0].goal?.partners,["Ari"]);
  assert.deepEqual(project(w,study),after);
});

test("an inconclusive comparison, refusal, missing reply or missing filing preserves all 60 days", () => {
  const denied = calendars.map(anchor => example(anchor)).find(({ w,filed }) =>
    schedule(w.seed,filed,"seeded").delivery?.result === "declined");
  assert.ok(denied);
  const { w,filed,acts } = denied;
  for (const study of [schedule(w.seed,filed,"inconclusive"),schedule(w.seed,filed,"seeded"),
    schedule(w.seed,filed,"no-reply"),schedule(w.seed,undefined,"seeded")]) {
    const result = project(w,study);
    verifyStudy(result,study.filed ? acts : [],study);
    assert.deepEqual(result.steps,w.steps);
    assert.equal(finished(result,"Lou","safety",days),false);
  }
});

test("projection refuses a wrong addressee, unknown concern, broken link or impossible day", () => {
  const { w,filed } = example();
  const study = schedule(w.seed,filed,"conclusive");
  const d = study.delivery!;
  for (const change of [{ actor:"Ari" },{ request:"another" },{ day:filed.request.day },{ day:days+1 }]) {
    assert.throws(() => project(w,{ ...study,delivery:{ ...d,...change } }),/Unaddressed|pre-delivery/);
  }
  assert.throws(() => project(w,{ ...study,filed:{ ...filed,concern:"absent" } }),/Unaddressed/);
  assert.throws(() => project(w,{ ...study,filed:undefined }),/Unaddressed/);
});

test("the full agenda prefix, same-day decisions and source filing must replay exactly", () => {
  const { w,acts,filed } = example();
  const study = schedule(w.seed,filed,"conclusive");
  const changed = structuredClone(w);
  changed.steps.find(s => s.actor === filed.actor && s.day === study.delivery!.day)!.stress++;
  assert.throws(() => project(changed,study),/pre-delivery/);
  const result = project(w,study);
  assert.throws(() => verifyStudy(result,acts.slice(1),study),/Changed filing/);
  assert.throws(() => verifyStudy(result,acts,{ ...study,
    filed:{ ...filed,request:{ ...filed.request,subject:"another-version" } } }),/Changed filing/);
});
