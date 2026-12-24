import assert from "node:assert/strict";
import test from "node:test";
import { rehearseDay, rehearseWithReadings, type DailyResult, type Slot } from "../../lib/rehearsal/daily";
import { relationshipPolicy } from "../../lib/rehearsal/frames";
import type { Actor } from "../../lib/rehearsal/types";
import type { DailySeed as Seed } from "../../lib/rehearsal/daily-seed";
import type { ProposedMove } from "../../lib/characters/reasoning-types";
import type { EncounterReader } from "../../lib/rehearsal/reading-types";

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const empty = { version: 0, beats: [] };
const project = "fiction";
type Variant = "idle" | "work" | "urgent" | "separate" | "strained";
function seed(day: number, variant: Variant = "idle"): Seed {
  const actors = ["Sam", "Lee"].map((id, i): Actor => {
    const fade = i === 1 && (variant === "urgent" || variant === "work") ? 14 : 0;
    return { id, name: id, role: "supporting", threshold: 90, stress: 10, restStress: 10,
      rate: 10, scored: false, views: [], happiness: 0, restHappiness: 0,
      concerns: [{ id: id + "-home", title: "An evening together with " + (i ? "Sam" : "Lee"),
        test: "Agree on a date.", kind: "Aspiration", intensity: 90 - (day - 1) * fade, fade }] };
  });
  if (variant === "urgent" || variant === "work") actors[1].concerns.push({
    id: "work", title: "Run an independent check", test: "Check the result", kind: "Aspiration",
    intensity: 74, fade: 0, ...(variant === "urgent" && { commitment: "private-work-commitment" }),
  });
  const relationships = relationshipPolicy(project, actors, [{
    project_id: project, kind: "home", hub_id: "Lee", other_id: "Sam", concern_id: "Sam-home",
    revision: 1, hub_revision: 1, other_revision: 1, policy: {
      other: { behavior: variant === "separate" ? "pursue" : "ask", knowledge: "knows", rule: 1,
        outlook: variant === "strained" ? "strained" : "open" },
      hub: { behavior: "protect", knowledge: "knows", rule: 1, outlook: "open" },
    },
  }]);
  return { day, anchor: "2026-01-01", today: "2026-01-0" + day, regions: [], exposures: [],
    actors, relationships, routeLearning: true, routeVersion: 2, intentPolicy: { version: 1, moves: [] } };
}
function slot(s: Seed, parent: DailyResult | null): Slot {
  return { day: s.day, id: "run" + s.day, run_date: s.today, project, generation: "one",
    opening: 1, parent_id: parent?.id ?? null, beat_version: 0 };
}
function next(s: Seed, parent: DailyResult | null, request?: ProposedMove, proposal?: ProposedMove,
  calls: number[] = []) {
  const read: EncounterReader = async input => {
    calls.push(input.day);
    const nextMove = input.self.id === "Sam" ? request : proposal;
    return nextMove ? { nextMove, rule: 1, evidence: ["aim","witnessed"], why: "We spoke.",
      interpretation: "I heard an answer.", question: "What next?" } : null;
  };
  return rehearseWithReadings(slot(s, parent), s, empty, copy(parent), read);
}
const today = (r: DailyResult) => r.run.steps.filter(s => s.day === r.day);
const notes = (r: DailyResult) => today(r).flatMap(s => s.routeNotes ?? []);
async function agreed(variant: Variant = "idle", request: ProposedMove = "ask", nextMove?: ProposedMove) {
  const one = await next(seed(1, variant), null, request, "plan");
  return next(seed(2, variant), one, nextMove);
}

test("a requester can explicitly accept a time and both can attend without another reading", async () => {
  for (const request of ["ask", "offer", "plan"] as const) {
    const two = await agreed("idle", request);
    const closing = notes(two).filter(n => n.type === "closing");
    assert.deepEqual(closing.map(n => n.move), request === "plan" ? [] : ["accept"]);
    assert.equal(notes(two).filter(n => n.type === "booking").length, 2);
    assert.equal(notes(two).some(n => n.type === "outcome"), false);
    if (request !== "plan") assert.match(two.summary.actions.join(" "), /Sam accepted the time Lee proposed/);
    const calls: number[] = [];
    const three = await next(seed(3), two, undefined, undefined, calls);
    assert.deepEqual(calls, []);
    const actions = three.run.scenes.find(s => s.appointment)?.appointment?.actions;
    assert.deepEqual(actions?.map(a => a.act), ["attended", "attended"]);
    assert.match(three.summary.actions.join(" "), /spent the planned time together/);
    const outcomes = notes(three).filter(n => n.type === "outcome");
    assert.equal(outcomes.length, 2);
    assert.ok(outcomes.every(n => n.outcome === "together" && n.fromDay === 2 && n.delta > 0));
    assert.equal(outcomes.find(n => n.partner === "Lee")!.move, request);
    assert.deepEqual(copy(three), copy(rehearseDay(slot(seed(3), two), seed(3), empty, copy(two))));
    const four = await next(seed(4), three);
    assert.equal(four.run.scenes.filter(s => s.appointment).length, 1);
  }
});

test("a strained caller or an existing separate plan can leave an offer open", async () => {
  for (const variant of ["strained", "separate"] as const) {
    const two = await agreed(variant);
    assert.deepEqual(notes(two).filter(n => n.type === "closing").map(n => n.move), ["pause"]);
    assert.equal(notes(two).some(n => n.type === "booking"), false);
    assert.match(two.summary.actions.join(" "), /left the proposed time open/);
    const three = await next(seed(3, variant), two);
    assert.equal(three.run.scenes.some(s => s.appointment), false);
  }
});

test("an unaddressed competing goal does not erase a prior agreement", async () => {
  for (const variant of ["work", "urgent"] as const) {
    const two = await agreed(variant);
    const three = await next(seed(3, variant), two);
    const job = today(three).find(s => s.actor === "Lee")!.goal!;
    assert.equal(job.concern, "work");
    assert.deepEqual(job.partners, []);
    assert.equal(three.summary.note, undefined);
    if (variant === "work") {
      assert.match(three.summary.actions.join(" "), /spent the planned time together/);
      assert.ok(notes(three).some(n => n.type === "outcome" && n.delta > 0));
      continue;
    }
    assert.equal(three.run.scenes.some(s => s.appointment), false);
    assert.equal(notes(three).some(n => n.type === "outcome"), false);
    assert.match(three.summary.actions.join(" "), /Lee asked Sam to move.*Day 4, citing another priority/);
    assert.match(three.summary.actions.join(" "), /Sam agreed to move/);
    assert.doesNotMatch(JSON.stringify(three.summary), /private-work-commitment/);
    const four = await next(seed(4, variant), three);
    const receipt = four.run.scenes.find(s => s.appointment)?.appointment!;
    assert.equal(receipt.agreed, 2);
    assert.deepEqual(receipt.actions.map(a => [a.actor, a.act, a.day]), [["Lee","cancelled",4]]);
    const outcomes = notes(four).filter(n => n.type === "outcome");
    assert.equal(outcomes.length, 2);
    assert.ok(outcomes.every(n => n.delta < 0 && n.outcome === "broken" && n.fromDay === 2));
    assert.match(four.summary.actions.join(" "), /Lee cancelled.*another priority/);
    assert.doesNotMatch(JSON.stringify(four.summary), /private-work-commitment/);
    assert.deepEqual(copy(four), copy(rehearseDay(slot(seed(4, variant), three), seed(4, variant), empty, copy(three))));
  }
});

test("a fresh hold prevents delivery, a separate plan explicitly cancels", async () => {
  const hold = await next(seed(3), await agreed("idle", "ask", "pause"));
  assert.equal(hold.run.scenes.some(s => s.appointment), false);
  assert.equal(notes(hold).length, 0);
  const cancelled = await next(seed(3), await agreed("idle", "ask", "pursue"));
  assert.deepEqual(cancelled.run.scenes.find(s => s.appointment)?.appointment?.actions.map(a =>
    [a.actor, a.act]), [["Sam","cancelled"]]);
  assert.equal(notes(cancelled).filter(n => n.type === "outcome" && n.outcome === "broken").length, 2);
});

test("a one-day conflict can clear, with no credit until both arrive on the new date", async () => {
  const two = await agreed();
  const s = seed(3);
  s.exposures.push({ actor: "Lee", day: 3, coverage: true, surveys: [], through: s.today,
    cues: [{ type: "Report", date: s.today, concern: "Lee-home", id: "new", subject: "local",
      title: "Local news", reason: "private-test-marker", effect: "raise", stress: 1, happiness: 0 }] });
  const three = await next(s, two);
  assert.equal(notes(three).filter(n => n.type === "reschedule").length, 2);
  assert.equal(notes(three).some(n => n.type === "outcome"), false);
  assert.match(three.summary.actions.join(" "), /citing a conflicting obligation/);
  assert.doesNotMatch(three.summary.actions.join(" "), /private-test-marker|spent the planned time/);
  const four = await next(seed(4), three);
  const attendance = four.run.scenes.find(s => s.appointment)?.appointment!;
  assert.equal(attendance.agreed, 2);
  assert.deepEqual(attendance.actions.map(a => [a.actor, a.act, a.day]),
    [["Sam","attended",4],["Lee","attended",4]]);
  assert.equal(notes(four).filter(n => n.type === "outcome" && n.delta > 0 && n.fromDay === 2).length, 2);
});

test("a fallback line, legacy setting, or missing original proposal cannot create a closing acceptance", async () => {
  for (const condition of ["fallback", "legacy", "off", "tampered"] as const) {
    const s = seed(1);
    if (condition === "legacy") delete s.routeVersion;
    if (condition === "off") delete s.routeLearning;
    const first = await next(s, null, "ask", condition === "fallback" ? undefined : "plan");
    if (condition === "tampered") first.run.scenes[0].perspective!.sides[1].action = "Made up a date.";
    const second = await next(seed(2), first);
    assert.equal(notes(second).some(n => n.type === "booking" || n.type === "closing"), false);
    assert.equal((await next(seed(3), second)).run.scenes.some(s => s.appointment), false);
  }
});
