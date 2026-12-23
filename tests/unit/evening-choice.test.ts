import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseEvening } from "../../lib/rehearsal/evening-choice";
import type { FrameSide } from "../../lib/rehearsal/frames";
import type { Performance } from "../../lib/rehearsal/route-experience";
import type { Actor, Goal, Step } from "../../lib/rehearsal/types";

// The booking names the partner. The winning agenda item has no addressee.
function due(intensity = 70, committed = false): Parameters<typeof chooseEvening>[0] {
  const home = { id: "time", kind: "Aspiration" as const, title: "Shared evening",
    test: "Spend time together", intensity: 40, fade: 0 };
  const work = { ...home, id: "project", title: "Finish the draft", test: "Submit the draft",
    intensity, commitment: committed ? "Promised the editor" : undefined };
  const actor: Actor = { id: "a", name: "Sky", role: "supporting", stress: 10, happiness: 0,
    restStress: 10, restHappiness: 0, rate: 25, threshold: 60, scored: false, views: [], concerns: [home,work] };
  const plan: Performance = { actor: actor.id, partner: "b", concern: home.id, kind: "home",
    role: "responder", day: 1, move: "plan", intensity: home.intensity, committed: false };
  const goal: Goal = { concern: work.id, intensity, aim: work.title, test: work.test, kind: work.kind,
    commitment: work.commitment, tactic: "verify", why: "", since: 1, started: 1, task: "",
    initiative: false, partners: [] };
  const step: Step = { day: 2, actor: actor.id, through: null, stress: 10, happiness: 0,
    burden: 0, response: "", shift: 0, changed: false, crossing: false, goal };
  const side: FrameSide = { rule: 1, behavior: "protect", knowledge: "knows", outlook: "open" };
  return { actor, plan, step, side, level: home.intensity, held: false, busy: false,
    replacement: false, knownConflictTomorrow: false };
}

test("the existing commitment wins ties even when the agenda names no partner", () => {
  // A 40-point concern with an accepted date has weight 0.70.
  assert.equal(chooseEvening(due(70)).move, "protect");
  assert.equal(chooseEvening(due(71)).move, "renegotiate");
  assert.equal(chooseEvening(due(40,true)).move, "protect");
  assert.equal(chooseEvening(due(50)).move, "protect");
  assert.equal(chooseEvening(due(50,true)).move, "renegotiate");
  const input = due(71);
  input.plan.committed = true;
  assert.equal(chooseEvening(input).move, "renegotiate");
});

test("the current concern level and the actor's temperament set the decision boundaries", () => {
  const input = due();
  assert.equal(chooseEvening({ ...input, level: 38 }).move, "renegotiate");
  for (const threshold of [60,85]) {
    input.actor.threshold = threshold;
    for (const [offset,move] of [[-11,"protect"],[-10,"renegotiate"],[-1,"renegotiate"],[0,"unavailable"]] as const) {
      input.step.stress = threshold + offset;
      assert.equal(chooseEvening(input).move,move);
    }
  }
  const strained = due();
  strained.side.outlook = "strained";
  assert.equal(chooseEvening(strained).reason,"I need more time");
});

test("an obligation permits a request to move while a hold or missing goal prevents delivery", () => {
  const input = due();
  input.busy = true;
  assert.equal(chooseEvening(input).move,"renegotiate");
  assert.equal(chooseEvening(input).reason,"a conflicting obligation");
  for (const blocked of [{ ...input, held:true }, { ...input, step:{ ...input.step, goal:undefined } }]) {
    assert.deepEqual(chooseEvening(blocked),{ actor:"a", day:2, move:"unavailable",
      reason:"no delivery", acceptsTomorrow:false });
  }
});

test("tomorrow's known conflict rules out moving the appointment but leaves tonight available", () => {
  const free = chooseEvening({ ...due(), knownConflictTomorrow:true });
  assert.equal(free.move,"protect");
  assert.equal(free.acceptsTomorrow,false);
  const conflict = chooseEvening({ ...due(90), knownConflictTomorrow:true });
  assert.equal(conflict.move,"cancel");
  assert.equal(conflict.acceptsTomorrow,false);
});

test("the replacement gets a fresh comparison with the same partner and no automatic outcome", () => {
  const first = chooseEvening(due(90));
  assert.equal(first.move,"renegotiate");
  assert.equal(first.acceptsTomorrow,true);
  for (const [level,move] of [[50,"protect"],[90,"cancel"]] as const) {
    const next = due(level);
    next.replacement = true;
    next.step.day = first.day + 1;
    assert.equal(chooseEvening(next).move,move);
  }
});

test("only a withdrawal for this partner and concern can cancel through a reading", () => {
  const input = due();
  const goal = input.step.goal!;
  goal.readingMove = { day:1, partner:input.plan.partner, move:"pursue" };
  assert.equal(chooseEvening(input).move,"protect");
  goal.concern = input.plan.concern;
  goal.readingMove.partner = "other";
  assert.equal(chooseEvening(input).move,"protect");
  goal.readingMove.partner = input.plan.partner;
  assert.equal(chooseEvening(input).move,"cancel");
  assert.equal(chooseEvening(input).reason,"a separate plan");
});

test("a known separate plan or retired concern can generate a cancellation", () => {
  const input = due();
  input.side.behavior = "pursue";
  input.side.knowledge = "suspects";
  assert.equal(chooseEvening(input).move,"protect");
  input.side.knowledge = "knows";
  assert.equal(chooseEvening(input).move,"cancel");
  assert.equal(chooseEvening({ ...due(), level:0 }).reason,"my plans have changed");
});

test("changing personal names and private wording cannot steer a decision or expose either", () => {
  const input = due(55,true);
  const original = structuredClone(input);
  const result = chooseEvening(input);
  assert.deepEqual(input,original);
  input.actor.name = "Another participant";
  input.step.goal!.aim = "Protect time at home";
  input.step.goal!.commitment = "private-marker";
  assert.deepEqual(chooseEvening(input),result);
  assert.ok(!JSON.stringify(result).includes("private-marker"));
});
