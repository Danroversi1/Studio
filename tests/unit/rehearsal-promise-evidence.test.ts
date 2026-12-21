import assert from "node:assert/strict";
import test from "node:test";
import { promiseEvidence, type PromiseRecord } from "../../lib/rehearsal/promise-evidence";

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
