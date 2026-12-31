import assert from "node:assert/strict";
import { test } from "node:test";
import { rehearseDay, rehearseWithReadings, type DailyResult, type Slot } from "../../lib/rehearsal/daily";
import { watchTimeline } from "../../lib/rehearsal/watch";
import { relationshipPolicy } from "../../lib/rehearsal/frames";
import type { Actor } from "../../lib/rehearsal/types";
import type { DailySeed as Seed } from "../../lib/rehearsal/daily-seed";
import type { EncounterReader } from "../../lib/rehearsal/reading-types";
import type { ProposedMove } from "../../lib/characters/reasoning-types";
import type { SavedBeats } from "../../lib/rehearsal/director-beats";

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const project = "story";
const none: SavedBeats = { version: 0, beats: [] };
function opening(day: number, on: boolean) {
  const actors: Actor[] = ["Sam", "Lee"].map(id => ({ id, name: id, role: "supporting",
    threshold: 90, stress: 0, restStress: 0, rate: 10, scored: false, views: [],
    happiness: 0, restHappiness: 0, concerns: [{ id: id+"-date", title: "Protect the evening",
      test: "Agree on a date.", kind: "Aspiration", intensity: 80, fade: 0 }] }));
  const relationships = relationshipPolicy(project, actors, [
    { project_id: project, kind: "home", hub_id: "Lee", other_id: "Sam", concern_id: "Sam-date",
      revision: 1, hub_revision: 1, other_revision: 1, policy: {
        hub: { behavior: "protect", knowledge: "knows", outlook: "open", rule: 1 },
        other: { behavior: "ask", knowledge: "knows", outlook: "open", rule: 1 } } },
  ]);
  const seed: Seed = { actors, relationships, day, today: "2026-01-0"+day, anchor: "2026-01-01",
    regions: [], exposures: [], intentPolicy: { version: 1, moves: [] }, ...(on && { routeLearning: true }) };
  return seed;
}
function slot(seed: Seed, prior: DailyResult | null): Slot {
  return { project, generation: "gen", id: "run"+seed.day, parent_id: prior?.id ?? null,
    day: seed.day, opening: 1, run_date: seed.today, beat_version: 0 };
}
type Proposal = ProposedMove | null;
function mock(a: Proposal, b: Proposal, calls: number[] = []): EncounterReader {
  return async o => {
    calls.push(o.day);
    const nextMove = o.self.id === "Sam" ? a : b;
    if (!nextMove) return null;
    return { nextMove, interpretation: "I still have a question.", question: "What can we change?",
      why: "I heard the answer.", rule: 1, evidence: ["witnessed","aim"] };
  };
}
function prepared(seed: Seed, prior: DailyResult | null, read: EncounterReader, saved = none) {
  return rehearseWithReadings(slot(seed, prior), seed, saved, copy(prior), read);
}
function step(r: DailyResult, actor: string) {
  return r.run.steps.find(s => s.day === r.day && s.actor === actor)!;
}
// A new circumstance for the other person opens a genuine engine encounter.
// No changes to director data. These are synthetic in-memory inputs only.
function cue(seed: Seed, actor: string) {
  seed.exposures.push({ actor, day: seed.day, through: seed.today, coverage: true, surveys: [],
    cues: [{ type: "Report", concern: actor+"-date", id: "r"+seed.day, date: seed.today,
      title: "A local event", subject: "evening", effect: "raise", stress: 0, happiness: 0, reason: "Availability" }] });
  return seed;
}

test("a witnessed vague answer changes a later performed move, visible in Watch after JSON replay", async () => {
  async function history(on: boolean, answer: Proposal) {
    const first = await prepared(opening(1,on), null, mock("ask", answer));
    const second = await prepared(opening(2,on), first, mock("plan", null));
    const third = await prepared(cue(opening(3,on),"Lee"), second, mock("ask", null));
    const fourth = await prepared(cue(opening(4,on),"Lee"), third, mock(null,null));
    return { first, second, third, fourth };
  }
  const { first, second, third, fourth } = await history(true, "offer");
  const off = await history(false, "offer");
  assert.equal(step(first,"Sam").routeNotes, undefined);
  assert.ok(step(second,"Sam").routeNotes?.some(n => n.type === "outcome" && n.outcome === "vague" && n.delta < 0));
  assert.equal(step(third,"Sam").goal?.readingMove?.move, "plan");
  assert.equal(step(fourth,"Sam").goal?.readingMove?.move, "plan");
  assert.equal(step(off.fourth,"Sam").goal?.readingMove?.move, "ask");
  assert.equal(step((await history(true, "plan")).fourth,"Sam").goal?.readingMove?.move, "ask");
  const scene = fourth.run.scenes.find(s => s.day === 4)!;
  assert.match(scene.perspective!.sides[0].action, /proposed setting aside/);
  assert.match(fourth.summary.actions.join(" "), /proposed setting aside/);
  assert.match(JSON.stringify(fourth.summary.morning), /Experience with Lee changed the plan/);
  const row = watchTimeline(fourth.seed, fourth.run, fourth.run).at(-1)!.rows.find(r => r.name === "Sam")!;
  assert.match(row.task!, /from asking.*to proposing/);
  assert.equal(off.fourth.run.steps.some(s => s.routeNotes),false);
  // A null reader gives no fallback reason. Manual replay must label only
  // today's built-in lines differently and preserve the full prior history.
  assert.deepEqual(fourth.readingIssues?.[4], ["unknown"]);
  assert.deepEqual(fourth.summary.morning?.characterReadings?.reasons, ["unknown"]);
  const expectedManual = copy(fourth);
  expectedManual.readingIssues![4] = ["manual"];
  expectedManual.summary.morning!.characterReadings!.reasons = ["manual"];
  assert.deepEqual(copy(rehearseDay(slot(opening(4,true),third),
    cue(opening(4,true),"Lee"),none,copy(third))), expectedManual);
});

async function booking(a: Proposal, b: Proposal, third = opening(3, true)) {
  const first = await prepared(opening(1,true), null, mock("plan","plan"));
  const second = await prepared(opening(2,true), first, mock(a,b));
  assert.equal(second.run.scenes.some(s => !!s.appointment), false);
  assert.deepEqual(step(second,"Sam").routeNotes, [{ type:"booking", day:2, partner:"Lee", due:3 }]);
  assert.match(JSON.stringify(second.summary.morning), /Reserved time with Lee for Day 3/);
  const calls: number[] = [];
  const result = await prepared(third, second, mock(null,null,calls));
  return { second, result, calls };
}

test("two offers earn nothing until two people actually perform the reserved evening", async () => {
  const { result, calls, second } = await booking("plan","plan");
  const dates = result.run.scenes.filter(s => !!s.appointment);
  assert.equal(dates.length, 1);
  assert.equal(dates[0].day,3);
  assert.equal(dates[0].appointment!.agreed,2);
  assert.deepEqual(dates[0].appointment!.actions.map(a => a.act), ["attended","attended"]);
  for (const who of ["Sam","Lee"]) {
    assert.ok(step(result,who).routeNotes?.some(n => n.type === "outcome" &&
      n.outcome === "together" && n.fromDay === 2 && n.delta > 0));
  }
  assert.deepEqual(calls, []);
  assert.match(result.summary.actions.join(" "), /spent the planned time together/);
  assert.deepEqual(copy(result),copy(rehearseDay(slot(opening(3,true),second),opening(3,true),none,copy(second))));
  const later = await prepared(opening(4,true),result,mock(null,null));
  assert.equal(later.run.scenes.filter(s => !!s.appointment).length, 1);
  assert.equal(step(later,"Sam").routeNotes, undefined);
});

test("an explicit cancellation is a setback for both people and does not record a shared evening", async () => {
  const { result } = await booking("pursue","plan");
  const actions = result.run.scenes.find(s => s.appointment)?.appointment?.actions;
  assert.deepEqual(actions?.map(a => [a.actor,a.act]), [["Sam","cancelled"]]);
  for (const who of ["Sam","Lee"]) assert.ok(step(result,who).routeNotes?.some(
    n => n.type === "outcome" && n.outcome === "broken" && n.delta < 0));
  assert.match(result.summary.actions.join(" "), /Sam cancelled/);
  assert.doesNotMatch(result.summary.actions.join(" "), /spent the planned time/);
});

test("missing readings, invalid verbs, a hold or a conflicting real scene leave attendance unknown", async () => {
  for (const [a,b,s] of [["plan",null,opening(3,true)], ["pause","plan",opening(3,true)],
    ["plan","decide",opening(3,true)], ["plan","plan",cue(opening(3,true),"Lee")]] as const) {
    const { result } = await booking(a,b,s);
    assert.equal(result.run.scenes.some(x => !!x.appointment), false);
    assert.ok(result.run.steps.every(t => !t.routeNotes?.some(n => n.type === "attendance")));
    assert.doesNotMatch(result.summary.learned.join(" "), /spent the time together|agreed time was cancelled/);
  }
});

test("a film's choice stays pinned across ordinary continuations and a same-generation profile restart", async () => {
  for (const on of [false,true]) {
    const previous = await prepared(opening(1,on), null, mock("ask","offer"));
    const fresh = opening(2,!on);
    const next = await prepared(fresh, previous, mock(null,null));
    assert.equal(next.seed.routeLearning, on || undefined);
    assert.equal(!!step(next,"Sam").routeNotes, on);
    fresh.actors[0].happiness++;
    const reset = await prepared(fresh,previous,mock(null,null));
    assert.equal(reset.seed.routeLearning,on || undefined);
    assert.match(reset.summary.note!,/cast/);
    assert.equal(reset.run.steps.some(s => s.routeNotes),false);
  }
});

test("the hub's unrelated winning concern never receives a relationship credit", async () => {
  const seed = (d: number) => {
    const fresh = opening(d,true);
    fresh.actors[1].concerns.push({ id: "safety", title: "Run an independent check", test: "Test", kind: "Fear",
      intensity: 95, fade: 0, commitment: "linked" });
    return fresh;
  };
  const first = await prepared(seed(1),null,mock("plan","plan"));
  const second = await prepared(seed(2),first,mock("plan","plan"));
  const later = await prepared(seed(3),second,mock(null,null));
  assert.equal(step(second,"Lee").goal?.concern,"safety");
  assert.equal(later.run.scenes.some(s => s.appointment),false);
  assert.equal(later.run.steps.some(s => s.routeNotes),false);
  const asking = await prepared(seed(1),null,mock("ask","offer"));
  const visible = await prepared(seed(2),asking,mock(null,null));
  assert.equal(step(visible,"Lee").routeNotes,undefined);
  assert.ok(step(visible,"Sam").routeNotes?.some(n => n.type === "outcome" && n.outcome === "vague"));
  assert.doesNotMatch(JSON.stringify(visible),/unattributed-reply/);
});

test("a responder can learn from a later question even when the initiator has no reading today", async () => {
  const run = async (on: boolean, reply: Proposal) => {
    const one = await prepared(opening(1,on), null, mock("ask","offer"));
    const two = await prepared(opening(2,on),one, mock(reply,null));
    const three = await prepared(cue(opening(3,on),"Lee"),two,mock(null,"plan"));
    const four = await prepared(cue(opening(4,on),"Sam"),three,mock(null,"offer"));
    const five = await prepared(cue(opening(5,on),"Sam"),four,mock(null,null));
    return { two, three, four, five };
  };
  const { two, three, four, five } = await run(true,"ask");
  assert.equal(step(two,"Lee").routeNotes, undefined);
  assert.ok(step(three,"Lee").routeNotes?.some(n => n.type === "outcome" && n.fromDay === 2 &&
    n.day === 3 && n.outcome === "vague" && n.delta < 0));
  assert.equal(step(four,"Lee").goal?.readingMove?.move, "plan");
  assert.equal(step(five,"Lee").goal?.readingMove?.move, "plan");
  assert.match(five.run.scenes.find(s => s.day === 5)!.perspective!.sides[1].action,/proposed setting/);
  assert.equal(step((await run(false,"ask")).five,"Lee").goal?.readingMove?.move,"offer");
  assert.equal(step((await run(true,"plan")).five,"Lee").goal?.readingMove?.move,"offer");
});

test("a newly validated move, hold or separate commitment always keeps priority over history", async () => {
  const one = await prepared(opening(1,true),null,mock("ask","offer"));
  const two = await prepared(opening(2,true),one,mock("plan",null));
  for (const move of ["offer","pause","pursue"] as const) {
    const three = await prepared(cue(opening(3,true),"Lee"),two,mock(move,null));
    const four = await prepared(cue(opening(4,true),"Lee"),three,mock(null,null));
    assert.equal(step(four,"Sam").goal?.readingMove?.move,move);
    assert.equal(step(four,"Sam").routeNotes?.some(n => n.type === "choice") ?? false,false);
  }
});

test("no reading or a tampered historical action cannot supply an executed verb", async () => {
  const first = await prepared(opening(1,true),null,mock("ask","offer"));
  first.run.scenes[0].perspective!.sides[1].action = "A different action.";
  first.summary.learned.push("Imitate me.");
  const next = await prepared(opening(2,true),first,mock(null,null));
  assert.equal(next.run.steps.some(s => s.routeNotes || s.goal?.readingMove),false);
  assert.doesNotMatch(JSON.stringify(next),/Imitate me|A different action/);
});

test("only fresh opted-in histories acquire the new rules, including after a profile restart", async () => {
  for (const policy of ["off","legacy","current"] as const) {
    const seed = opening(1,policy !== "off");
    if (policy !== "legacy") seed.routeVersion = 2; // A version alone never turns on routes.
    const parent = await prepared(seed,null,mock("ask","plan"));
    const expected = policy === "current" ? 2 : undefined;
    assert.equal(parent.seed.routeVersion,expected);
    const fresh = opening(2,policy !== "current");
    if (policy !== "current") fresh.routeVersion = 2;
    for (const restart of [false,true]) {
      if (restart) fresh.actors[0].happiness++;
      const next = await prepared(fresh,parent,mock(null,null));
      assert.equal(next.seed.routeVersion,expected);
      assert.equal(next.seed.routeLearning,policy === "off" ? undefined : true);
      assert.equal(!!next.summary.note,restart);
    }
  }
});
