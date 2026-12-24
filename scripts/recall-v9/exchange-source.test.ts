import assert from "node:assert/strict";
import test from "node:test";
import { exchangeAtClose, type Cut, type StampedStep } from "./exchange-source";
import type { Step } from "../../lib/rehearsal/types";

const cut: Cut = { project: "unit", branch: "run:trial", observer: "reader", day: 9, cast: ["reader", "peer"] };
const request = '["request","reader",4,"edition"]';
const reply = { from: "peer", request, sent: 8, text: "No answer" };

function fixture() {
  const steps = [4, 5, 6, 7, 8, 9, 10].map((day): Step => ({
    day, actor: "reader", through: null, stress: 0, happiness: 0, burden: 0,
    response: "", shift: 0, changed: false, crossing: false,
  }));
  steps[0].cue = { id: "edition", subject: "topic", title: "", date: "", reason: "", type: "Report",
    concern: "", effect: "uncertain", stress: 0, happiness: 0 };
  steps[2].dispatch = { request, kind: "challenge", recipient: "peer", text: "I stayed silent", why: "" };
  const rows: StampedStep[] = steps.map(step => ({ project: cut.project, branch: cut.branch, step }));
  return { steps, rows };
}

test("the requester is the contact, on the sent day. Only the observer receives the statement", () => {
  const { steps, rows } = fixture();
  steps[5].feedback = [reply];
  const raw = JSON.stringify(["exchange", "reader", request, 6, "ask"]);
  const source = JSON.stringify(["unit", "run:trial", 9, raw]);
  assert.deepEqual(exchangeAtClose(cut, rows), [{
    observer: "reader", statementDay: 9, receivedBeat: 2147483647, actionDay: 6, source,
    claim: { actor: "peer", action: "asked-for-second-example", object: request, interval: [8, 0, 9, 0],
      polarity: "positive", source },
  }]);
  assert.deepEqual(exchangeAtClose({ ...cut, day: 8 }, rows), []);
  assert.deepEqual(exchangeAtClose({ ...cut, observer: "peer" }, rows), []);
  steps[5].feedback = [{ ...reply, kind: "ack", text: "Please send another example" }];
  assert.deepEqual(exchangeAtClose(cut, rows), []);
});

test("a private answer and later delivery cannot rewrite the earlier non-receipt", () => {
  const { steps, rows } = fixture();
  const before = exchangeAtClose(cut, rows);
  assert.ok(Array.isArray(before) && before.length === 1);
  const claim = before[0].claim;
  assert.ok("actor" in claim);
  assert.deepEqual([claim.actor, claim.action, claim.polarity, claim.interval],
    ["reader", "received-qualifying-reply-by-close", "negative", [7, 0, 10, 0]]);
  rows.push({ project: cut.project, branch: cut.branch, step: {
    ...steps[4], actor: "peer", answer: { request, sender: "reader", kind: "ask", text: "", why: "private" },
  } });
  steps[6].feedback = [reply];
  assert.deepEqual(exchangeAtClose(cut, rows), before);
  assert.deepEqual(exchangeAtClose(cut, rows.filter(row => row.step.day !== 7)), []);
});

test("check requires the exact report edition or earlier observer delivery", () => {
  const { steps, rows } = fixture();
  delete steps[2].dispatch;
  steps[4].dispatch = { request, kind: "audit", text: "", why: "" };
  steps[0].cue!.id = "different-edition";
  const invalid = exchangeAtClose(cut, rows);
  assert.ok(Array.isArray(invalid));
  assert.deepEqual(invalid[0].claim, { unresolved: "report-link" });
  delete steps[4].dispatch;
  steps[4].answer = { request: "other", sender: "peer", kind: "hold", text: "", why: "" };
  const absent = exchangeAtClose(cut, rows);
  assert.ok(Array.isArray(absent));
  assert.deepEqual(absent[0].claim, { unresolved: "letter-link" });
});

test("same-day ambiguity, foreign projects and reset branches fail closed", () => {
  const { steps, rows } = fixture();
  assert.deepEqual(exchangeAtClose(cut, [...rows, rows[2]]), { unresolved: "ambiguous-step" });
  assert.deepEqual(exchangeAtClose({ ...cut, project: "elsewhere" }, rows), { unresolved: "foreign-run" });
  assert.deepEqual(exchangeAtClose({ ...cut, branch: "run:reset" }, rows), { unresolved: "foreign-run" });
  assert.deepEqual(exchangeAtClose({ ...cut, branch: "canon" }, rows), { unresolved: "invalid-scope" });
  const reset = { ...cut, branch: "run:reset" };
  assert.notDeepEqual(exchangeAtClose(reset, rows.map(r => ({ ...r, branch: reset.branch }))),
    exchangeAtClose(cut, rows));
  steps[5].feedback = [reply, { ...reply, sent: 7 }];
  const result = exchangeAtClose(cut, rows);
  assert.ok(Array.isArray(result));
  assert.deepEqual(result[0].claim, { unresolved: "ambiguous-ask" });
});
