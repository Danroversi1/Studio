import assert from "node:assert/strict";
import { test } from "node:test";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { closes, conditions, filing, schedule, timeline, verifyStudy } from "../../lib/rehearsal/resolution-lab";
import { retestCalendar } from "../../lib/rehearsal/retest-schedule";
import { retests } from "../../lib/rehearsal/retests";
import type { Performance } from "../../lib/rehearsal/route-experience";
import type { World } from "../../lib/rehearsal/route-play";
import type { Step } from "../../lib/rehearsal/types";

function report(id = "edition-1"): World {
  const seed = learningFixture(calendars[0]);
  const frame = seed.relationships!.frames.find(f => f.kind === "research")!;
  const exposure = seed.exposures.find(e => e.actor === "Lou")!;
  seed.exposures = [exposure];
  exposure.cues[0].id = id;
  const step: Step = { actor:"Lou", day:exposure.day, through:exposure.through,
    cue:{ ...exposure.cues[0] }, stress:10, happiness:0, burden:0, response:"", shift:0,
    changed:false, crossing:false,
    goal:{ concern:"safety", intensity:70, aim:"Check", test:"Check", kind:"Fear",
      tactic:"verify", why:"", since:1, started:1, task:"", initiative:false, partners:[] } };
  const steps = Array.from({ length:60 },(_,i) => i+1 === step.day ? step :
    { ...step, day:i+1, cue:undefined, goal:{ ...step.goal! } });
  return { seed, steps, openings:[{frame,day:1}], objectives:[["safety","independent"],["method","method"]] };
}

function pair(day: number): Performance[] {
  const shared = { day, kind:"research", intensity:70, committed:false } as const;
  return [
    { ...shared, actor:"Zed", partner:"Lou", concern:"method", role:"initiator", move:"offer" },
    { ...shared, actor:"Lou", partner:"Zed", concern:"safety", role:"responder", move:"test" },
  ];
}

test("file once for the exact report version on the first witnessed test at or after exposure", () => {
  const w = report();
  const acts = [...pair(1), ...pair(23), ...pair(47)];
  const original = structuredClone({w,acts});
  assert.equal(filing(w,pair(6)),undefined);
  assert.equal(filing(w,pair(7))!.request.day,7);
  assert.deepEqual(filing(w,acts),{ actor:"Lou",partner:"Zed",concern:"safety",report:7,
    request:{actor:"Lou",day:23,subject:"edition-1",id:JSON.stringify(["request","Lou",23,"edition-1"])} });
  assert.deepEqual({w,acts},original);
  assert.equal(filing(report("edition-2"),acts)!.request.subject,"edition-2");
});

test("filing requires the matching feed, available date, monitoring report and verification goal", () => {
  const changes: ((w:World) => void)[] = [
    w => w.seed.exposures.length = 0, w => w.seed.exposures[0].actor = "Zed",
    w => w.seed.exposures[0].day++, w => w.seed.exposures[0].through = w.seed.today,
    w => w.seed.exposures[0].cues[0].id = "edition-2",
    w => w.seed.exposures[0].cues[0].angle = "release",
    w => w.steps[6].cue!.angle = undefined, w => w.steps[6].cue!.type = "Market",
    w => w.steps[6].cue!.date = w.seed.exposures[0].cues[0].date = w.seed.today,
    w => w.seed.today = "2026-01-06", w => w.steps[6].goal!.tactic = "consult",
    w => w.steps[6].goal!.concern = "other", w => w.steps[22].goal!.concern = "other",
  ];
  for (const change of changes) {
    const w = report();
    change(w);
    assert.equal(filing(w,pair(23)),undefined,String(change));
  }
  const w = report();
  w.steps.push(structuredClone(w.steps[6]));
  assert.throws(() => filing(w,pair(23)),/Ambiguous version/);
  w.objectives.push(["second","independent"]);
  assert.throws(() => filing(w,pair(23)),/Ambiguous research/);
});

test("a private goal, wrong pair, peer suggestion or unwitnessed test cannot start a study", () => {
  const w = report(), [a,b] = pair(23);
  const invalid: Performance[][] = [[],[b],[a],[{...a,move:"test"},{...b,move:"ask"}],
    [a,{...b,concern:"method"}],[a,{...b,partner:"Ari"}],[{...a,partner:"Ari"},b],
    [{...a,day:22},b],[{...a,role:b.role},b],[{...a,kind:"home"},{...b,kind:"home"}],pair(61)];
  for (const acts of invalid) {
    const filed = filing(w,acts);
    assert.equal(filed,undefined);
    for (const c of conditions) {
      const study = schedule(w.seed,filed,c);
      assert.deepEqual(study,{condition:c});
      assert.equal(timeline(study).outcome,"no filing");
    }
  }
});

test("seeded deliveries match #33 including declined, incomplete, matching and differing pairs", () => {
  const seen = new Set<string>(), deliveryLag = new Set<number>();
  for (let i = 0; i < 80; i++) {
    const w = report("sample-" + i), filed = filing(w,pair(23))!;
    const [actual] = retests(retestCalendar(w.seed),1,[filed.request],undefined,undefined,60);
    const [message] = actual.deliveries;
    const base = schedule(w.seed,filed,"seeded");
    assert.deepEqual(base.delivery,{actor:"Lou",request:filed.request.id,day:message.day,result:actual.status});
    seen.add(actual.status);
    deliveryLag.add(message.day - actual.resolvedDay!);
    const yes = schedule(w.seed,filed,"conclusive"), partial = schedule(w.seed,filed,"inconclusive");
    const silent = schedule(w.seed,filed,"no-reply");
    assert.deepEqual(partial.delivery,{...yes.delivery,result:"inconclusive"});
    assert.equal(silent.delivery,undefined);
    assert.equal(silent.filed,filed);
    assert.equal(timeline(silent).outcome,"no reply");
    assert.equal(closes(partial),undefined);
    assert.equal(closes(silent),undefined);
    assert.equal(closes(yes),yes.delivery!.day);
    assert.ok(yes.delivery!.day >= 25 && yes.delivery!.day <= 30);
    if (actual.status === "declined") {
      assert.ok([24,25].includes(actual.resolvedDay!));
      assert.equal(timeline(base).outcome,"declined");
      assert.equal(closes(base),undefined);
    } else {
      assert.equal(yes.delivery!.day,message.day);
      if (actual.status === "inconclusive") assert.equal(closes(base),undefined);
      else assert.deepEqual(base.delivery,yes.delivery);
    }
    // A later witness shifts receipt by the same interval, without rerolling any channel.
    for (const c of ["seeded","conclusive","inconclusive"] as const) {
      const later = schedule(w.seed,filing(w,pair(30)),c);
      const original = schedule(w.seed,filed,c);
      assert.equal(later.delivery!.day,original.delivery!.day+7);
      assert.equal(later.delivery!.result,original.delivery!.result);
    }
  }
  assert.deepEqual(seen,new Set(["declined","inconclusive","consistent","different"]));
  assert.deepEqual(deliveryLag,new Set([0,1,2]));
});

test("receipt day governs closure even at the horizon, with no tomorrow beyond day 60", () => {
  const w = report();
  const at = (day:number) => schedule(w.seed,filing(w,pair(day)),"conclusive");
  const lag = at(23).delivery!.day-23;
  assert.equal(timeline(at(59-lag)).firstEligibleDay,60);
  assert.equal(closes(at(60-lag)),60);
  assert.equal(timeline(at(60-lag)).firstEligibleDay,undefined);
  assert.equal(at(61-lag).delivery,undefined);
  for (const c of conditions) assert.equal(schedule(w.seed,filing(w,pair(60)),c).delivery,undefined);
});

test("validate against the actor's actual action and calendar before using a delivery", () => {
  const w = report(), acts = pair(23), filed = filing(w,acts)!;
  const study = schedule(w.seed,filed,"conclusive");
  verifyStudy(w,acts,structuredClone(study));
  const d = study.delivery!;
  for (const delivery of [{...d,actor:"Zed"},{...d,request:"changed"},{...d,day:d.day-1},
    {...d,result:"declined" as const},undefined])
    assert.throws(() => verifyStudy(w,acts,{...study,delivery}),/Changed filing/);
  assert.throws(() => verifyStudy(report("edition-2"),acts,study),/Changed filing/);
  assert.throws(() => verifyStudy(w,pair(24),study),/Changed filing/);
  assert.throws(() => verifyStudy(w,[],study),/Changed filing/);
  assert.throws(() => schedule(w.seed,{...filed,report:24},"seeded"),/Unlinked filing/);
  assert.throws(() => schedule(w.seed,{...filed,actor:"Zed"},"seeded"),/Unlinked filing/);
});
