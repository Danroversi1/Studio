import assert from "node:assert/strict";
import { test } from "node:test";
import { afterContact, evaluatePressure } from "../../lib/rehearsal/initiative-pressure";
import type { FrameSide } from "../../lib/rehearsal/frames";
import type { Actor, Pressure, Step } from "../../lib/rehearsal/types";

// Synthetic people and deadlines. No opening, scheduler or director inputs.
function example(day: number, intensity = 65, threshold = 60) {
  const concern: Pressure = { id: "time", title: "Protect time together", kind: "Aspiration",
    test: "Spend an evening together.", intensity, fade: 0 };
  const actor: Actor = { id: "Sky", name: "Sky", role: "supporting", concerns: [concern], views: [],
    stress: 0, happiness: 0, restStress: 0, restHappiness: 0, rate: 20, threshold, scored: false };
  const step: Step = { actor: actor.id, day, stress: 0, happiness: 0, through: null, burden: 0,
    response: "", shift: 0, changed: false, crossing: false };
  const side: FrameSide = { behavior: "ask", knowledge: "knows", outlook: "open", rule: 1 };
  return { actor, concern, step, side, day, relieved: false, learned: 0 };
}

test("initiative grows with an unresolved concern and uses the actor's own threshold", () => {
  const early = evaluatePressure(example(2));
  const late = evaluatePressure(example(9));
  assert.equal(early.gap, 1);
  assert.equal(late.gap, 8);
  assert.ok(late.gross > early.gross);
  assert.ok(evaluatePressure(example(5, 80)).gross > evaluatePressure(example(5, 20)).gross);
  const recent = evaluatePressure({ ...example(9), lastContact: 8 });
  assert.equal(recent.gap, 1);
  assert.ok(recent.gross < late.gross);
  for (const threshold of [25, 60, 90]) {
    assert.equal(evaluatePressure(example(9, 65, threshold)).threshold, threshold);
  }
});

test("a known personal deadline grows more urgent, expires and stays with its owner and concern", () => {
  const event = { actor: "Sky", concern: "time", knownDay: 4, dueDay: 8 };
  const amount = (day: number, row = event) =>
    evaluatePressure({ ...example(day), deadlines: [row] }).deadline;
  assert.equal(amount(3), 0);
  assert.equal(amount(4), 5);
  assert.equal(amount(7), 12.5);
  assert.equal(amount(8), 25);
  assert.equal(amount(9), 0);
  assert.equal(amount(8, { ...event, actor: "Lee" }), 0);
  assert.equal(amount(8, { ...event, concern: "work" }), 0);
  const input = example(8);
  input.concern.commitment = "linked";
  assert.equal(evaluatePressure(input).deadline, 0);
});

test("an unanswered question can outlast contact, while a good answer eases the pressure", () => {
  const input = { ...example(9), lastContact: 7 };
  const ordinary = evaluatePressure(input);
  const owed = evaluatePressure({ ...input, unansweredSince: 4 });
  const answered = evaluatePressure({ ...input, relieved: true });
  assert.equal(ordinary.owed, 0);
  assert.equal(owed.gap, 2);
  assert.ok(owed.owed > 0);
  assert.ok(owed.gross > ordinary.gross);
  assert.ok(answered.net < ordinary.net);
});

test("a vague response preserves the original question day and a concrete answer clears it", () => {
  const first = afterContact({ relieved: false }, 3, "ask", "offer", true);
  assert.equal(first.unansweredSince, 3);
  const later = afterContact(first, 8, "ask", "pause", true);
  assert.deepEqual(later, { lastContact: 8, unansweredSince: 3, relieved: false });
  const answered = afterContact(later, 9, "ask", "plan", true);
  assert.equal(answered.unansweredSince, undefined);
  assert.equal(answered.relieved, true);
  const reply = afterContact(answered, 10, "challenge", "test", false);
  assert.equal(reply.unansweredSince, 10);
  assert.equal(reply.relieved, false);
});

test("stress is relative to the actor's resting state and evaluations are side-effect free", () => {
  const input = example(6);
  input.step.stress = 45;
  const saved = structuredClone(input);
  const strained = evaluatePressure(input);
  const resting = evaluatePressure({ ...input, actor: { ...input.actor, restStress: 45 } });
  assert.ok(strained.stress > resting.stress);
  assert.deepEqual(input, saved);
  assert.deepEqual(evaluatePressure(input), strained);
});

test("an earlier setback can prevent a crossing, while an ordinary quiet day is not avoidance", () => {
  const base = example(2, 10, 20);
  const input = { ...base, lastContact: 1, deadlines: [
    { actor: "Sky", concern: "time", knownDay: 1, dueDay: 2 },
  ] };
  const ready = evaluatePressure(input);
  const hesitant = evaluatePressure({ ...input, learned: -0.4 });
  assert.ok(ready.net >= ready.threshold);
  assert.equal(ready.avoided, false);
  assert.equal(ready.inhibition, 0);
  const anxious = evaluatePressure({ ...input, step: { ...base.step, stress: 18 },
    side: { ...base.side, outlook: "strained" } });
  assert.ok(anxious.gross > ready.gross && anxious.dread > ready.dread);
  assert.equal(anxious.avoided, true);
  assert.equal(anxious.inhibition, 0);
  assert.equal(hesitant.inhibition, 40);
  assert.equal(hesitant.gross, ready.gross);
  assert.ok(hesitant.gross >= hesitant.threshold && hesitant.net < hesitant.threshold);
  assert.equal(hesitant.avoided, true);
  assert.equal(evaluatePressure({ ...input, learned: 0.25 }).inhibition, 0);
  const quiet = evaluatePressure({ ...example(2, 10, 90), learned: -0.4 });
  assert.ok(quiet.gross < quiet.threshold);
  assert.equal(quiet.avoided, false);
});
