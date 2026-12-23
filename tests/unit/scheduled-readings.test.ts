import test from "node:test";
import { strict as assert } from "node:assert";
import { rehearseDay, rehearseWithReadings, type DailyResult, type Slot } from "../../lib/rehearsal/daily";
import { encounterReader } from "../../lib/rehearsal/reading-job";
import { relationshipPolicy, type FrameKind, type FrameRow } from "../../lib/rehearsal/frames";
import { morningPath } from "../../lib/rehearsal/morning";
import { dayReadings, type ReadingIssue } from "../../lib/rehearsal/reading-status";
import { readingGoals } from "../../lib/rehearsal/reading-goals";
import { findings } from "../../lib/rehearsal/writer-packet";
import type { EncounterObservation, EncounterReader } from "../../lib/rehearsal/reading-types";
import type { Proposal, ProposedMove } from "../../lib/characters/reasoning-types";
import type { Actor, Seed } from "../../lib/rehearsal/types";
import type { SavedBeats } from "../../lib/rehearsal/director-beats";

const film = "film", saved = { version: 0, beats: [] };
const reload = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function fresh(day: number): Seed {
  const actors: Actor[] = ["Rae","Ari","Kit"].map(id => ({
    id, name: id, role: "supporting", stress: id === "Kit" ? 54 : 0,
    happiness: 0, restStress: 0, restHappiness: 0, rate: 12, threshold: 60, scored: false, views: [],
    concerns: [{ id: id+"-aim", title: id+" only goal", test: "", intensity: 70, fade: 0, kind: "Aspiration" }],
  }));
  const base = { project_id: film, revision: 2, hub_id: "Rae", hub_revision: 3, other_revision: 2 };
  const frames: FrameRow[] = [
    { ...base, kind: "research", other_id:"Ari", concern_id:"Ari-aim", policy:{
      hub:{ rule:1, behavior:"recheck", knowledge:"conceals", outlook:"open" },
      other:{ rule:2, behavior:"share", knowledge:"knows", outlook:"open" },
    } },
    { ...base, kind: "home", other_id:"Kit", concern_id:"Kit-aim", policy:{
      hub:{ rule:3, behavior:"defer", knowledge:"conceals", outlook:"open" },
      other:{ rule:4, behavior:"ask", knowledge:"conceals", outlook:"guarded" },
    } },
  ];
  return { day, actors, today: "2026-02-0"+day, anchor:"2026-02-01", exposures:[], regions:[],
    intentPolicy:{ version:1, moves:[] }, relationships: relationshipPolicy(film,actors,frames) };
}
const slot = (seed: Seed, parent: DailyResult | null): Slot => ({
  project:film, id:"r"+seed.day, generation:"trial", parent_id:parent?.id ?? null,
  run_date:seed.today, opening:1, day:seed.day, beat_version:0,
});
const scheduled = (seed: Seed, parent: DailyResult | null, read: EncounterReader, events: SavedBeats = saved) =>
  rehearseWithReadings(slot(seed,parent),seed,events,reload(parent),read);
// Only the reason for using the built-in lines can differ between a manual
// run and a scheduled run with no valid replies. Compare every other field.
function withoutReasons(result: DailyResult) {
  const { readingIssues, ...copy } = reload(result);
  const status = copy.summary.morning!.characterReadings!;
  status.reasons = [];
  return copy;
}
const meeting = (result: DailyResult, day: number, kind: FrameKind) =>
  result.run.scenes.find(s => s.day === day && s.perspective?.kind === kind)!;
const step = (r: DailyResult, day: number, who: string) => r.run.steps.find(s => s.actor===who && s.day===day)!;
const proposal = (tag: string, nextMove: ProposedMove): Proposal => ({
  interpretation: "I wonder about "+tag+".", why: "I noticed "+tag+".", question: "What might change "+tag+"?",
  rule: 2, evidence: ["witnessed","aim"], nextMove,
});
const synthetic: EncounterReader = async o => proposal(o.self.id+"-"+o.kind+"-private",
  o.kind === "research" ? "test" : o.self.id === "Kit" ? "pursue" : "plan");

test("A scheduled encounter constructs one prompt per side without a director-provided scene or a private bystander", async () => {
  const seed = fresh(1), log: EncounterObservation[] = [];
  const first = await scheduled(seed,null,async o => { log.push(o); return synthetic(o); });
  const control = rehearseDay(slot(seed,null),seed,saved,null);
  assert.deepEqual(log.map(o => [o.self.id,o.partner]), [["Ari","Rae"],["Rae","Ari"],["Kit","Rae"],["Rae","Kit"]]);
  assert.deepEqual(first.run.steps, control.run.steps);
  assert.deepEqual(first.seed, control.seed);
  assert.ok(log.every(o => o.aim===o.self.id+" only goal" && !o.allowed.includes("decide")));
  assert.match(log[0].witnessed,/whether to publish/);
  assert.match(log[2].witnessed,/lost the thread/);
  assert.doesNotMatch(JSON.stringify(log[2]), /Ari|Rae only goal|private|publish|research|other.*stake|distracted/);
  assert.match(log[3].history,/distracted/);
  assert.equal(log[2].history, "");
  assert.equal(log[2].self.stress,54);
  assert.equal(log[2].outlook,"guarded");
  assert.equal(log[2].nextOutlook,"strained");
  assert.equal(log[2].reading,meeting(control,1,"home").perspective!.sides[0].before);
  const home = meeting(first,1,"home");
  assert.equal(home.perspective!.sides[0].proposal?.nextMove,"pursue");
  assert.equal(home.perspective!.sides[0].after,"I wonder about Kit-home-private.");
  assert.equal(first.summary.morning?.question,"What might change Kit-home-private?");
  assert.match(first.summary.learned.join(" "),/Kit-home-private/);
  assert.doesNotMatch(first.summary.actions.join(" "),/separate plans|private/);
  assert.doesNotMatch(JSON.stringify(first.seed),/private|proposal|witnessed/);
});

test("Saved interpretations survive JSON reload and shape the following day without redrawing history", async () => {
  const first = await scheduled(fresh(1),null,synthetic);
  first.summary.learned = ["FAKE"];
  const before = reload(first);
  const log: EncounterObservation[] = [];
  const second = await scheduled(fresh(2),first,async o => { log.push(o); return null; });
  assert.deepEqual(reload(first),before);
  assert.deepEqual(reload(second.run.scenes.filter(s=>s.day===1)),before.run.scenes);
  assert.deepEqual(log.map(o => o.day),[2,2,2,2]);
  const home = log.find(o => o.self.id==="Kit")!;
  assert.equal(home.reading,"I wonder about Kit-home-private.");
  assert.match(home.history,/Day 1 .*lost the thread/);
  assert.doesNotMatch(JSON.stringify(home),/Ari|Rae-home-private|FAKE|publish/);
  assert.match(second.summary.carried.join(" "),/Kit-home-private/);
  assert.doesNotMatch(JSON.stringify(second),/FAKE/);
  assert.deepEqual(step(second,2,"Kit").goal?.readingMove,{ day:1, partner:"Rae", move:"pursue" });
  assert.equal(step(second,2,"Ari").goal?.readingMove?.move,"test");
  assert.match(meeting(second,2,"research").perspective!.sides[0].action,/another example/);
  assert.match(meeting(second,2,"home").perspective!.sides[0].action,/separate plans/);
  // Both readings changed, so the central observer uses the later one. The researcher's private text
  // cannot leak into a packet for the home scene or the evening observer.
  assert.equal(step(second,2,"Rae").goal?.readingMove?.partner,"Kit");
  const options = { seed:second.seed, run:second.run, sources:"both" as const, learning:true,
    plans:[], savedThrough:2, backfill:false };
  const homeScene = meeting(second,2,"home");
  const homePacket = findings(options,{ scene:homeScene, actor:homeScene.left, question:homeScene.question,
    day:2, stakes:[], followUps:[] });
  assert.match(homePacket,/Kit-home-private/);
  assert.doesNotMatch(homePacket,/Ari-research-private|Rae-research-private|Rae only goal · Suggest a test/);
  const morningPacket = findings(options,morningPath(second.seed,second.run,2)!);
  assert.match(morningPacket,/Ari-research-private/);
  assert.doesNotMatch(morningPacket,/Kit-home-private|Rae-home-private|Suggest a time to protect together/);
  const manual = rehearseDay(slot(fresh(2),first),fresh(2),saved,reload(first));
  assert.deepEqual(withoutReasons(second),withoutReasons(manual));
  assert.deepEqual(manual.summary.morning?.characterReadings?.reasons,["manual"]);
  const third = await scheduled(fresh(3),second,async () => null);
  assert.ok(third.run.steps.filter(s => s.day===3).every(s => !s.goal?.readingMove));
  assert.deepEqual(reload(third.run.scenes.filter(s => s.day < 3)),reload(second.run.scenes));
});

test("When one side fails, only that side falls back. No authorization or invalid replies preserve 9.2 exactly", async () => {
  const seed = fresh(1);
  const expected = rehearseDay(slot(seed,null),seed,saved,null);
  for (const read of [async () => null, async () => { throw Error("PRIVATE_ERROR"); },
    async () => proposal("invalid","decide"), async () => ({ ...proposal("empty","ask"), why:"" })])
    assert.deepEqual(withoutReasons(await scheduled(seed,null,read)),withoutReasons(expected));
  const mixed = await scheduled(seed,null,async o => o.self.id === "Kit" ? proposal("one side","pause") : null);
  assert.deepEqual(meeting(mixed,1,"home").perspective!.sides[1],meeting(expected,1,"home").perspective!.sides[1]);
  const later = await scheduled(fresh(2),mixed,async () => null);
  assert.equal(step(later,2,"Kit").goal?.tactic,"pause");
  assert.equal(meeting(later,2,"home"),undefined);
  assert.doesNotMatch(later.summary.actions.join(" "),/Kit asked|Kit said/);
});

test("Priority, fading, a director beat and a changed frame all override yesterday’s move", async () => {
  const pick: EncounterReader = async o => o.self.id === "Kit" ? proposal("old","plan") : null;
  const one = await scheduled(fresh(1),null,pick);
  const directed = await scheduled(fresh(2),one,pick,{version:0,beats:[
    {id:"new",day:2,origin:"director",basis:"fiction",text:"A message arrives.",actors:["Kit"],intensity:1},
  ]});
  assert.equal(step(directed,2,"Kit").goal?.readingMove,undefined);
  const changed = fresh(2);
  changed.relationships!.frames[1].revision++;
  const reset = await scheduled(changed,one,async () => null);
  assert.match(reset.summary.note!,/relationships changed/);
  assert.doesNotMatch(JSON.stringify(reset),/about old|readingMove/);
  for (const alternate of [true,false]) {
    const seed=fresh(1), actor=seed.actors[2];
    actor.concerns[0].fade=70;
    if (alternate) actor.concerns.push({ ...actor.concerns[0], id:"replacement", title:"New aim", intensity:60, fade:0 });
    const start=await scheduled(seed,null,pick);
    const second=fresh(2);
    second.actors[2].concerns=actor.concerns.map(c=>({ ...c,intensity:Math.max(0,c.intensity-c.fade) }));
    const result=await scheduled(second,start,async () => null);
    assert.equal(result.summary.note,undefined);
    assert.equal(step(result,2,"Kit").goal?.readingMove,undefined);
    assert.equal(meeting(result,2,"home"),undefined);
  }
});

test("Old unframed chains and quiet days never create model work, and a fresh generation sees no lessons", async () => {
  const seed=fresh(1);
  delete seed.relationships;
  const calls: EncounterObservation[]=[];
  const observe: EncounterReader=async o=>{ calls.push(o); return null; };
  const old=await scheduled(seed,null,observe);
  const continued=await scheduled(fresh(2),old,observe);
  assert.equal(continued.seed.relationships,undefined);
  assert.deepEqual(continued.summary.morning?.characterReadings,{model:0,builtIn:0,reasons:["unframed"]});
  assert.equal(calls.length,0);
  const start=await scheduled(fresh(1),null,observe);
  const day2=await scheduled(fresh(2),start,observe);
  calls.length=0;
  await scheduled(fresh(3),day2,observe);
  assert.equal(calls.length,0);
  const newSlot={...slot(fresh(1),null),generation:"other"};
  const reset=await rehearseWithReadings(newSlot,fresh(1),saved,null,observe);
  assert.deepEqual(reset.summary.carried,[]);
  assert.ok(calls.every(o=>!o.history.includes("Day 1")));
});

test("Real job wiring with injected services keeps one observer's knowledge out of the other prompts and saved seed", async () => {
  const seed = fresh(1), current = slot(seed,null), inputs: string[] = [], billed: unknown[] = [];
  const read = encounterReader(current,"test-lease",{
    async reserve(args) {
      return { uid:"test-user",rules:["A","B","C","D","E"],knows:"PRIVATE_"+args.p_actor,suspects:"" };
    },
    async generate(_,json) {
      inputs.push(json);
      const context=JSON.parse(json);
      const answer=proposal("the question",context.observer==="Kit" ? "decide" : "ask");
      return { text: JSON.stringify(answer),complete:true,usage:{ input_tokens:100,output_tokens:30 } };
    },
    async bill(receipt) { billed.push(receipt); },
  });
  const result=await scheduled(seed,null,read);
  assert.equal(inputs.length,4);
  assert.equal(billed.length,4);
  assert.match(inputs[2],/PRIVATE_Kit/);
  assert.doesNotMatch(inputs[2],/PRIVATE_Rae|Ari|PRIVATE_Ari/);
  assert.doesNotMatch(JSON.stringify([result,billed]),/PRIVATE_|test-user.*rules|test-lease/);
  assert.equal(meeting(result,1,"home").perspective!.sides[0].proposal,undefined);
  assert.equal(meeting(result,1,"home").perspective!.sides[1].proposal?.nextMove,"ask");
});

test("A proposal can earn a follow-up without generating an endless series of meetings on quiet days", async () => {
  const first=await scheduled(fresh(1),null,synthetic);
  const second=await scheduled(fresh(2),first,synthetic);
  const inputs: EncounterObservation[]=[];
  const third=await scheduled(fresh(3),second,async o=>{ inputs.push(o); return synthetic(o); });
  assert.equal(inputs.length,0);
  assert.deepEqual(third.summary.morning?.characterReadings,{model:0,builtIn:0,reasons:["quiet"]});
  assert.equal(step(third,3,"Kit").goal?.readingMove?.move,"pursue");
  assert.equal(meeting(third,3,"home"),undefined);
  const fourth=await scheduled(fresh(4),third,async o=>{ inputs.push(o); return synthetic(o); });
  assert.equal(inputs.length,0);
  assert.equal(step(fourth,4,"Kit").goal?.readingMove,undefined);
  assert.deepEqual(reload(fourth.run.scenes),reload(second.run.scenes));
});

test("A standing hold and a stress threshold still beat a central observer's suggestion", async () => {
  for (const reason of ["hold","threshold"]) {
    const seed=(day:number)=>{
      const s=fresh(day);
      if(reason==="hold") s.intentPolicy!.moves.push({actor:"Rae",concern:"Rae-aim",tactic:"pause"});
      else {s.actors[0].stress=83; s.actors[0].rate=0;}
      return s;
    };
    const first=await scheduled(seed(1),null,synthetic);
    const next=await scheduled(seed(2),first,synthetic);
    assert.equal(step(next,2,"Rae").goal?.readingMove,undefined);
    assert.equal(step(next,2,"Rae").goal?.tactic,"pause");
  }
});

test("Another person’s private outlook can change the director’s question but cannot choose the central actor’s goal", async () => {
  const first = await scheduled(fresh(1),null,synthetic);
  const choose = (morningGap:number, eveningGap:number) => {
    const scenes = reload(first.run.scenes);
    const goals = readingGoals();
    for (const scene of scenes) {
      if (!scene.perspective) continue;
      scene.perspective.gap = scene.perspective.kind === "home" ? eveningGap : morningGap;
      goals.remember(scene,new Map(first.run.steps.map(s=>[s.actor,s])));
    }
    const steps = reload(first.run.steps).map(s => ({ ...s,day:2 }));
    goals.adopt(steps,()=>true);
    return steps.find(s=>s.actor==="Rae")!.goal?.readingMove;
  };
  assert.deepEqual(choose(2,0), {day:1,partner:"Kit",move:"plan"});
  assert.deepEqual(choose(0,2),choose(2,0));
});

test("Reading sources follow the saved day, independent of the current schedule and private history", async () => {
  const first = await scheduled(fresh(1), null, async (input, fallback) => {
    if (input.kind === "research") return synthetic(input);
    fallback?.("daily_exhausted");
    return null;
  });
  const mixed = { model: 2, builtIn: 2, reasons: ["daily_exhausted"] };
  assert.deepEqual(first.summary.morning?.characterReadings, mixed);
  const second = await scheduled(fresh(2), first, async (input, fallback) => {
    assert.doesNotMatch(JSON.stringify(input), /daily_exhausted/);
    fallback?.("schedule_changed");
    return null;
  });
  const snapshot = reload(second);
  assert.deepEqual(snapshot.run.scenes.filter(s => s.day === 2).map(s => s.perspective?.kind), ["research", "home"]);
  assert.deepEqual(dayReadings(snapshot.seed, snapshot.run, 1, snapshot.readingIssues?.[1]), mixed);
  assert.deepEqual(snapshot.summary.morning?.characterReadings, { model: 0, builtIn: 4, reasons: ["schedule_changed"] });
  assert.doesNotMatch(JSON.stringify([snapshot.run, snapshot.seed]), /schedule_changed|daily_exhausted/);
  const changed = fresh(2);
  changed.relationships!.frames[0].revision++;
  const clean = await scheduled(changed, first, synthetic);
  assert.deepEqual(clean.summary.morning?.characterReadings, { model: 4, builtIn: 0, reasons: [] });
  assert.equal(clean.readingIssues, undefined);
  assert.doesNotMatch(JSON.stringify(clean), /daily_exhausted/);
});

test("Count only validated replies and never save unrecognized failure details", async () => {
  const result = await scheduled(fresh(1), null, async (input, fallback) => {
    if (input.self.id === "Kit") return proposal("DECLINED","decide");
    if (input.self.id === "Ari") throw Error("HIDDEN_ERROR");
    fallback?.("HIDDEN_CODE" as ReadingIssue);
    return null;
  });
  assert.deepEqual(result.summary.morning?.characterReadings, { model: 0, builtIn: 4, reasons: ["unavailable","invalid"] });
  assert.doesNotMatch(JSON.stringify(result), /HIDDEN|DECLINED/);
});
