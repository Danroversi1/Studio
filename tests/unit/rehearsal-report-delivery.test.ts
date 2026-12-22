import assert from "node:assert/strict";
import test from "node:test";
import { observedReport, type ReportDispatch } from "../../lib/rehearsal/report-delivery";

const dispatch: ReportDispatch = {
  sender: "s", id: "result", sent: 3, visible: true, to: ["a", "b"], hidden: ["c", "d"],
};
const permitted = ["a", "b", "c", "d", "other"];
const arrival = { sender: "s", id: "result", day: 5, recipient: "a" };
const copy = { sender: "s", id: "result", sent: 3, day: 5 };

test("Visible addresses travel only in the observer's copy, independent of all other deliveries", () => {
  const sent = { ...dispatch, reason: "private", candidates: ["other"] };
  const own = { ...arrival, metadata: "private" };
  const others = [{ ...arrival, recipient: "b" }, { ...arrival, recipient: "c" }];
  assert.equal(observedReport(sent, permitted, true, others, "a", 6), undefined);
  for (const events of [[own], [...others, own]]) {
    const seen = observedReport(sent, permitted, true, events, "a", 6);
    assert.deepEqual(seen, { ...copy, to: ["a", "b"] });
    assert.notEqual(seen?.to, sent.to);
  }
  assert.deepEqual(observedReport(sent, permitted, true, others, "c", 6), { ...copy, to: ["a", "b"] });
  assert.equal(observedReport(sent, permitted, true, others, "d", 6), undefined);
});

test("Private addressing conceals every other recipient even with permission to publish names", () => {
  for (const publish of [false, true]) {
    const sent = { ...dispatch, visible: false };
    assert.deepEqual(observedReport(sent, permitted, publish, [arrival], "a", 6), copy);
    assert.deepEqual(observedReport({ ...sent, to: ["a"], hidden: [] }, permitted, publish, [arrival], "a", 6), copy);
  }
});

test("Unauthorized addresses, unauthorized disclosure and ambiguous recipients invalidate a send", () => {
  assert.equal(observedReport(dispatch, permitted, false, [arrival], "a", 6), undefined);
  assert.equal(observedReport(dispatch, ["a", "b", "c"], true, [arrival], "a", 6), undefined);
  for (const to of [["a", "c"], ["a", "a"], ["a", "s"], ["b"], [], ["a", "unknown"]]) {
    assert.equal(observedReport({ ...dispatch, to }, [...permitted, "s"], true, [arrival], "a", 6), undefined);
  }
});

test("Only the first matching actual arrival strictly after sending and before the cutoff counts", () => {
  const invalid = [
    { ...arrival, sender: "other" }, { ...arrival, id: "another" },
    ...[2, 3, 3.5, 6, 7].map((day) => ({ ...arrival, day })),
  ];
  assert.equal(observedReport(dispatch, permitted, true, [], "a", 6), undefined);
  assert.equal(observedReport(dispatch, permitted, true, invalid, "a", 6), undefined);
  assert.equal(observedReport(dispatch, permitted, true, [arrival], "a", 5), undefined);
  const valid = [arrival, ...invalid, { ...arrival, day: 4 }];
  assert.deepEqual(observedReport(dispatch, permitted, true, valid, "a", 6), { ...copy, day: 4, to: ["a", "b"] });
});
