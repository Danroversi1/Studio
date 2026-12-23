import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateGoal } from "../../lib/rehearsal/goal-outcomes";
import { DAYS, type Run, type Step } from "../../lib/rehearsal/types";

function example(send = true): Run {
  const steps = ["A", "B"].flatMap(actor =>
    Array.from({ length: DAYS }, (_, i): Step => ({
      actor, day: i + 1, through: null, stress: 0, happiness: 0, burden: 0, response: "", shift: 0,
      crossing: false, changed: false,
    })));
  const act = { request: "r", text: "", why: "" };
  steps[2].dispatch = send ? { ...act, kind: "share", recipient: "B" } : { ...act, kind: "wait" };
  if (send) {
    steps[DAYS + 3].inbox = [{ ...act, sender: "A", sent: 3, question: "" }];
    steps[DAYS + 4].answer = { ...act, kind: "hold", sender: "A" };
    steps[DAYS + 5].observations = [{ ...act, actor: "B", id: "check", kind: "checked", actionDay: 5, day: 6 }];
  }
  return { steps, scenes: [] };
}

test("only the independently completed check counts, with both controls restoring the exact evidence", () => {
  const on = example(), off = example(false);
  const compare = (a: Run, b: Run, c = b, d = b) => evaluateGoal("independent", "A", "r", 3, a, b, c, d);
  assert.equal(compare(on, off).outcome, "helped");
  assert.equal(compare(off, on).outcome, "hurt");
  assert.equal(compare(on, on).outcome, "unchanged");
  assert.equal(compare(on, off, off, on).outcome, "unknown");
  assert.equal(compare(on, off, on, off).outcome, "unknown");
  assert.equal(evaluateGoal("date", "A", "r", 3, on, off, off, off).outcome, "unknown");
  assert.equal(evaluateGoal("independent", "A", "r", 28, on, off, off, off).outcome, "unknown");
  const contradiction = example();
  contradiction.steps[2].dispatch = off.steps[2].dispatch;
  assert.equal(compare(on, contradiction).outcome, "unknown");
  const corrupt: ((s: Step[]) => void)[] = [
    s => s.pop(), s => delete s[DAYS + 5].observations,
    s => s[DAYS + 3].inbox![0].sender = "B", s => s[DAYS + 3].inbox![0].request = "other",
    s => s[DAYS + 3].inbox!.push(...s[DAYS + 3].inbox!), s => s[DAYS + 4].answer!.sender = "B",
    s => s[DAYS + 5].observations![0].actor = "A", s => s[DAYS + 5].observations![0].actionDay = 4,
    s => s[DAYS + 5].observations![0].request = "other", s => s[DAYS + 5].observations![0].day = 5,
  ];
  for (const change of corrupt) {
    const broken = example();
    change(broken.steps);
    assert.equal(compare(broken, off).outcome, "unknown");
  }
});

test("a delivered second example needs the linked ask, new example and correct correspondent", () => {
  const on = example(), off = example();
  const s = on.steps;
  s[DAYS + 4].answer!.kind = "ask";
  delete s[DAYS + 5].observations;
  s[5].feedback = [{ request: "r", from: "B", sent: 5, text: "" }];
  const next = { request: "second", inReplyTo: "r", text: "" };
  s[6].dispatch = { ...next, kind: "share", recipient: "B", why: "" };
  s[DAYS + 7].inbox = [{ ...next, sender: "A", sent: 7, question: "" }];
  const compare = () => evaluateGoal("advice", "B", "r", 5, on, off, off, off).outcome;
  assert.equal(compare(), "helped");
  s[DAYS + 7].inbox![0].inReplyTo = "other";
  assert.equal(compare(), "unknown");
  s[DAYS + 7].inbox![0].inReplyTo = "r";
  s[5].feedback![0].kind = "ack";
  assert.equal(compare(), "unknown");
});
