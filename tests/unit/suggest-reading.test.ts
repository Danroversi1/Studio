import test from "node:test";
import assert from "node:assert/strict";
import { suggestReading } from "../../lib/rehearsal/suggest-reading";
import type { Pressure } from "../../lib/rehearsal/types";

const ownership: Pressure = {
  id: "release", title: "Did my decision put anyone in danger?", kind: "Fear",
  test: "Review the decision", stake: "My own work might cause harm.", intensity: 70, fade: 0,
};
const oversight: Pressure = {
  id: "control", title: "Launch the prototype", kind: "Aspiration", test: "Confirm the checks",
  commitment: "Operators must retain control of the vehicle.", intensity: 50, fade: 0,
};
const crash = "The train crashes after the onboard guidance says clear.";

test("One incident, two independent suggestions using each participant’s own commitments", () => {
  const left = { concerns: [ownership] }, right = { concerns: [oversight] };
  const copy = structuredClone([left, right]);
  const a = suggestReading(crash, left, 3), b = suggestReading(crash, right, 3);
  assert.equal(a?.reading, "responsibility");
  assert.equal(a?.concern, "release");
  assert.equal(b?.reading, "threat");
  assert.equal(b?.concern, "control");
  assert.ok(a.reason && b.reason);
  assert.deepEqual([left, right], copy);
  assert.doesNotMatch(JSON.stringify(a), /prototype|retain control/);
  assert.doesNotMatch(JSON.stringify(b), /decision|my own work/i);
});

test("Relevance requires unambiguous evidence, independent of order, intensity or role", () => {
  const other = { ...ownership, id: "other", intensity: 10 };
  for (const concerns of [[other, ownership], [ownership, other]]) {
    assert.equal(suggestReading(crash, { concerns }, 0), undefined);
  }
  const actor = { concerns: [ownership] };
  for (const event of ["", "A train arrives.", "No train crashed.", "The train did not crash.",
    "Did a train crash?", "The stock market crashes.", "A database crashes.", "They missed a train."]) {
    assert.equal(suggestReading(event, actor, 0), undefined, event);
  }
  assert.equal(suggestReading(crash, { concerns: [{ ...ownership, title: "Public safety", stake: undefined }] }, 0), undefined);
});

test("Honor the selected day, including exact fade and rehearsal boundaries", () => {
  const actor = { concerns: [{ ...ownership, fade: 10 }] };
  assert.equal(suggestReading(crash, actor, 6)?.reading, "responsibility");
  for (const offset of [-1, 0.5, 7, 30]) assert.equal(suggestReading(crash, actor, offset), undefined);
});

test("Use distinctive resolution tests and stakes to distinguish gains, doubts and setbacks", () => {
  const actor = { concerns: [{ ...oversight, title: "Archive survival", test: "Restore original records",
    stake: "Preserve the village birth register." }] };
  for (const [event, reading] of [
    ["The village birth register is restored.", "opportunity"],
    ["The village birth register is disputed.", "doubt"],
    ["The village birth register is lost.", "threat"],
    ["The archive team recovered the original records.", "opportunity"],
  ]) assert.equal(suggestReading(event, actor, 0)?.reading, reading, event);
  assert.equal(suggestReading("A village register was lost and recovered.", actor, 0), undefined);
});

test("a named product can put a market lead at risk without assigning blame to its owner", () => {
  const market = { ...oversight, commitment: "Keep the R-17 release first to market." };
  const flight = "Flight 608 crashes after R-17 says clear.";
  const person = { ...ownership, title: "Did my reassurance put lives in danger?", stake: undefined };
  assert.equal(suggestReading(flight, { concerns: [person] }, 0)?.reading, "responsibility");
  assert.equal(suggestReading(flight, { concerns: [market] }, 0)?.reading, "threat");
  assert.equal(suggestReading(flight.replace("R-17", "R-1"), { concerns: [market] }, 0), undefined);
  assert.equal(suggestReading("I missed a train.", { concerns: [market] }, 0), undefined);
});
