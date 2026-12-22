import assert from "node:assert/strict";
import test from "node:test";
import {
  promiseEvidence,
  promiseReading,
  type PromiseClaim,
  type PromiseRecord,
  type PromiseUnsent,
} from "../../lib/rehearsal/promise-evidence";

const thread = { release: "r1", request: "check-1", checker: "a", requester: "b" };
const inbox = { ...thread, to: "a" };
const promise = { ...inbox, kind: "promise", day: 1, delivered: 2 } as const;
const first = { ...inbox, kind: "first-recommendation", day: 6, delivered: 8 } as const;
const dispatch = { ...thread, kind: "first-check-dispatch", to: "b", day: 3 } as const;
const receipt = { ...inbox, kind: "check-receipt", day: 4, delivered: 9 } as const;
const read = (...events: PromiseRecord[]) => promiseEvidence(thread, events, 12);

test("Only a witnessed undertaking and delivered proof can show compliance", () => {
  const history = [first, receipt, dispatch, promise];
  assert.equal(read(first, receipt, dispatch), "no-witnessed-promise");
  assert.equal(promiseEvidence(thread, history, 2), "no-witnessed-promise");
  assert.equal(promiseEvidence(thread, history, 9), "unknown");
  assert.equal(promiseEvidence(thread, history, 10), "kept");
  assert.equal(read(promise, first, receipt, receipt), "kept");
  assert.equal(read(promise, dispatch, receipt), "unknown");
  assert.equal(read(promise, first, dispatch), "unknown");
});

test("First recommendation before the checker's first dispatch proves a breach only once witnessed", () => {
  const history = [promise, first, { ...dispatch, day: 7 }];
  assert.equal(promiseEvidence(thread, history, 8), "unknown");
  assert.equal(promiseEvidence(thread, history, 9), "broken");
  assert.equal(read(promise, first), "unknown");
  assert.equal(read(promise, first, { ...receipt, day: 7 }), "unknown");
  assert.equal(read(promise, first, { ...dispatch, day: 7, to: "c" }), "unknown");
});

test("Unknown ordering and conflicting records never earn credit or blame", () => {
  assert.equal(read(promise, first, { ...dispatch, day: 6 }), "unknown");
  assert.equal(read(promise, first, { ...receipt, day: 6 }), "unknown");
  assert.equal(read(promise, first, { ...dispatch, day: 7 }, receipt), "unknown");
  assert.equal(read(promise, first, receipt, { ...first, day: 5 }), "unknown");
  assert.equal(read({ ...promise, delivered: 6 }, first, { ...dispatch, day: 7 }), "unknown");
  assert.equal(read(promise, first, { ...receipt, delivered: 3 }), "unknown");
});

test("Evidence never transfers across people, requests or releases", () => {
  const mismatches = [{ to: "c" }, { requester: "c" }, { checker: "c" }, { request: "check-2" }, { release: "r2" }];
  for (const patch of mismatches) {
    assert.equal(read({ ...promise, ...patch }, first, receipt), "no-witnessed-promise");
    assert.equal(read(promise, { ...first, ...patch }, receipt), "unknown");
    assert.equal(read(promise, first, { ...receipt, ...patch }), "unknown");
  }
  assert.throws(() => promiseEvidence({ ...thread, checker: "b" }, [], 3));
});

test("Learning waits until the next decision and never uses a later partner-only disclosure", () => {
  const proof = { ...dispatch, day: 7 };
  const history = [promise, first, proof];
  assert.equal(promiseEvidence(thread, history, 8), "unknown");
  assert.equal(promiseEvidence(thread, history, 9), "broken");
  assert.equal(read(...history, { ...receipt, to: "c" }), "broken");
  assert.equal(read({ ...promise, delivered: 13 }, first, proof), "no-witnessed-promise");
  assert.equal(read(promise, { ...first, delivered: 6 }, proof), "unknown");
});

const claim: PromiseClaim = { ...inbox, kind: "claim", from: "c", day: 3, sent: 3, delivered: 5 };
const unsent: PromiseUnsent = { ...thread, kind: "still-unsent", observer: "a", day: 4 };
const later = { ...dispatch, day: 5 };
const tentative = { verdict: "possible-breach", source: "hearsay", confidence: "tentative" };
const unknown = { verdict: "unknown", source: "none", confidence: "none" };

test("A delivered report needs a strictly later first dispatch or explicit local knowledge", () => {
  assert.deepEqual(promiseReading(thread, [promise], [claim], 10), unknown);
  assert.deepEqual(promiseReading(thread, [promise, dispatch], [claim], 10), unknown);
  assert.deepEqual(promiseReading(thread, [promise, later], [claim], 10), tentative);
  assert.deepEqual(promiseReading(thread, [promise], [claim, unsent], 5), unknown);
  assert.deepEqual(promiseReading(thread, [promise], [claim, unsent], 6), tentative);
  for (const patch of [{ day: 3 }, { day: 10 }, { observer: "c" }, { release: "r2" }])
    assert.deepEqual(promiseReading(thread, [promise], [claim, { ...unsent, ...patch }], 10), unknown);
});

test("A claim cannot stand in for the promise, a receipt or a first recommendation", () => {
  assert.equal(promiseReading(thread, [later], [claim], 10).verdict, "no-witnessed-promise");
  for (const patch of [
    { from: "a" }, { from: "b" }, { from: "" }, { to: "c" }, { request: "other" }, { checker: "c" },
    { release: "other" }, { requester: "c" }, { day: 2 }, { sent: 2 }, { sent: 5 }, { delivered: 10 },
  ])
    assert.deepEqual(promiseReading(thread, [promise, later], [{ ...claim, ...patch }], 10), unknown);
  // Also reject a misfiled report at runtime if its caller skipped type checking.
  const misplaced = claim as unknown as PromiseRecord;
  assert.equal(read(promise, misplaced, later), "unknown");
  assert.equal(read(promise, first, misplaced), "unknown");
  assert.equal(read(promise, { ...claim, kind: "first-recommendation" }, later), "unknown");
  assert.equal(read(promise, first, { ...claim, kind: "check-receipt" }), "unknown");
});

test("Retellings never upgrade a report and conflicting dates cannot be resolved by votes", () => {
  const copies = [claim, { ...claim, from: "d", delivered: 7 }, claim];
  assert.deepEqual(promiseReading(thread, [promise, later], copies, 10), tentative);
  assert.deepEqual(promiseReading(thread, [promise, later], [...copies, { ...claim, day: 4, sent: 4 }], 10), unknown);
});

test("Direct proof supersedes hearsay only when observable. Conflicting proof stays unresolved", () => {
  const proof = [promise, later, { ...receipt, day: 6 }, { ...first, day: 7 }];
  const reports = [claim, unsent];
  assert.deepEqual(promiseReading(thread, proof, reports, 8), tentative);
  assert.deepEqual(promiseReading(thread, proof, reports, 9), unknown);
  assert.deepEqual(promiseReading(thread, proof, reports, 10), {
    verdict: "kept", source: "direct", confidence: "confirmed",
  });
  const early = { ...first, day: 3 };
  assert.deepEqual(promiseReading(thread, [promise, later, early], reports, 10), {
    verdict: "broken", source: "direct", confidence: "confirmed",
  });
  assert.deepEqual(promiseReading(thread, [promise, later, { ...early, to: "d" }], reports, 10), tentative);
  assert.deepEqual(promiseReading(thread, [...proof, early], reports, 10), unknown);
  assert.deepEqual(promiseReading(thread, proof, [claim, { ...unsent, day: 7 }], 10), unknown);
});
