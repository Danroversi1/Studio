import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseEvening } from "../../lib/rehearsal/evening-choice";
import { reconsider, returnOrder } from "../../lib/rehearsal/cancellation-choice";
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

test("a witnessed cost must cover the entire lead on the due day", () => {
  const input = due(80);
  for (const replacement of [false,true]) {
    const state = { ...input,replacement };
    assert.deepEqual(reconsider(state,0),chooseEvening(state));
    assert.deepEqual(reconsider(state,0.099),chooseEvening(state));
    assert.equal(reconsider(state,0.1).move,"protect");
  }
  const blocked = { ...input, knownConflictTomorrow:true };
  assert.equal(reconsider(blocked,0.1).acceptsTomorrow,false);
  for (const value of [-0.1,NaN,0.41]) assert.throws(() => reconsider(input,value));
});

test("cost never overrides availability, competing obligations, strain or withdrawal", () => {
  const input = due(85);
  const { step,side } = input;
  for (const state of [
    { ...input,busy:true }, { ...input,held:true }, { ...input,level:0 },
    { ...input,step:{ ...step,goal:undefined } },
    ...[50,60].map(stress => ({ ...input,step:{ ...step,stress } })),
    { ...input,side:{ ...side,outlook:"strained" as const } },
    { ...input,side:{ ...side,behavior:"pursue" as const } }
  ]) {
    assert.notEqual(chooseEvening(state).move,"protect");
    assert.deepEqual(reconsider(state,0.4),chooseEvening(state));
  }
});

test("post-cancellation tie breaking preserves every legal move", () => {
  const moves = ["plan","ask","offer","pursue","pause"] as const;
  const { side } = due();
  const calm = returnOrder([...moves],side,false,false);
  assert.deepEqual(calm.slice(0,2),["ask","plan"]);
  const stressed = returnOrder([...moves],side,true,false);
  assert.equal(stressed[0],"pause");
  const busy = returnOrder([...moves],side,true,true);
  assert.equal(busy[0],"pursue");
  const strained = returnOrder([...moves],{ ...side,outlook:"strained" },false,false);
  assert.deepEqual(strained.slice(0,2),["pursue","pause"]);
  for (const order of [calm,stressed,busy,strained]) assert.deepEqual(order.sort(),[...moves].sort());
});
