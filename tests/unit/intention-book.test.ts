import assert from "node:assert/strict";
import { test } from "node:test";
import { answerTime, experience, reserve, settlement } from "../../lib/rehearsal/intention-book";
import { keyOf, type Attendance, type Performance } from "../../lib/rehearsal/route-experience";

const ready = { available: true, strained: false, separate: false };

function pair(move: "ask" | "offer" | "plan" = "ask") {
  const a: Performance = { kind: "home", day: 6, actor: "Sky", partner: "Lee", concern: "time",
    role: "initiator", move, intensity: 80, committed: false };
  const b: Performance = { ...a, actor: a.partner, partner: a.actor, concern: "evening",
    role: "responder", move: "plan", intensity: 20 };
  return { a, b };
}

function arrival({ actor, partner, concern, day }: Performance): Attendance {
  return { actor, partner, concern, day: day + 1, act: "attended" };
}

function witnessed(a: Performance, b: Performance, learn = true, omit?: string) {
  const book = experience(learn, omit);
  book.record(a);
  book.record(b);
  book.observe(a, b);
  return book;
}

test("only the original speaker can accept the exact time proposed in this home exchange", () => {
  for (const move of ["ask", "offer"] as const) {
    const { a, b } = pair(move);
    const closing = answerTime(a, b, ready);
    assert.ok(closing);
    assert.equal(closing.move, "accept");
    assert.equal(closing.request, a);
    assert.equal(closing.proposal, b);
    const date = reserve(a, b, closing);
    assert.equal(date.due, 7);
    assert.deepEqual(date.plans.map(p => p.move), [move, "plan"]);
    assert.throws(() => reserve(a, b), /reciprocal plans/);
    assert.throws(() => reserve(a, { ...b }, closing), /matching acceptance/);
    assert.throws(() => reserve({ ...a }, b, closing), /matching acceptance/);
    assert.throws(() => reserve({ ...a, day: 7 }, { ...b, day: 7 }, closing), /matching acceptance/);
    assert.throws(() => settlement({ ...date, due: 8 }, []), /Changed appointment/);
  }
});

test("a different partner, day, standing, role or counteroffer cannot create a closing reply", () => {
  const { a, b } = pair();
  assert.equal(answerTime(a, { ...b, actor: "Sam" }, ready), undefined);
  assert.equal(answerTime(a, { ...b, partner: "Sam" }, ready), undefined);
  assert.equal(answerTime(a, { ...b, day: 7 }, ready), undefined);
  assert.equal(answerTime(a, { ...b, role: "initiator" }, ready), undefined);
  assert.equal(answerTime({ ...a, kind: "research" }, { ...b, kind: "research", move: "test" }, ready), undefined);
  assert.equal(answerTime({ ...a, move: "plan" }, { ...b, move: "offer" }, ready), undefined);
  assert.equal(answerTime(a, { ...b, move: "offer" }, ready), undefined);
});

test("a pause due to availability, strain or separate plans cannot reserve the following day", () => {
  const { a, b } = pair();
  for (const [state, reason] of [
    [{ ...ready, available: false }, "unavailable"],
    [{ ...ready, strained: true }, "under strain"],
    [{ ...ready, separate: true }, "separate plans"],
  ] as const) {
    const closing = answerTime(a, b, state);
    assert.ok(closing);
    assert.equal(closing.move, "pause");
    assert.equal(closing.reason, reason);
    assert.throws(() => reserve(a, b, closing), /matching acceptance/);
  }
});

test("agreement and incomplete attendance give neither credit nor blame", () => {
  const { a, b } = pair();
  const book = witnessed(a, b);
  const date = reserve(a, b, answerTime(a, b, ready));
  const first = arrival(a), second = arrival(b);
  for (const events of [[], [first], [second], [first, { ...second, day: b.day }],
    [first, { ...second, concern: a.concern }], [first, { ...second, partner: "Sam" }]]) {
    assert.equal(settlement(date, events), undefined);
    assert.deepEqual(book.complete(date, events), []);
  }
  assert.throws(() => book.complete(date, [first, second, second]), /Ambiguous attendance/);
  assert.deepEqual(book.acts, [a, b]);
  assert.equal(book.receipts.length, 0);
  assert.equal(book.updates.length, 0);
});

test("two arrivals settle the witnessed question and proposal once, with each person's own weight", () => {
  const { a, b } = pair();
  const book = witnessed(a, b);
  const date = reserve(a, b, answerTime(a, b, ready));
  const visits = [arrival(b), arrival(a)];
  const updates = book.complete(date, visits);
  assert.equal(updates[0].source, a);
  assert.equal(updates[1].source, b);
  assert.deepEqual(updates.map(u => [u.day, u.outcome, u.source.move, u.delta]),
    [[7, "together", "ask", 0.25], [7, "together", "plan", 0.1]]);
  assert.equal(book.scores(a, 7).evidence.length, 0);
  assert.equal(book.scores(a, 8).evidence.length, 1);
  assert.throws(() => book.complete(date, visits), /Invalid receipt/);
  assert.equal(book.receipts.length, 2);
  assert.equal(book.updates.length, 2);
});

test("a delivered cancellation settles both sides while withholding one lesson preserves the evidence", () => {
  const { a, b } = pair("offer");
  const date = reserve(a, b, answerTime(a, b, ready));
  const cancellation: Attendance = { ...arrival(b), act: "cancelled" };
  assert.equal(settlement(date, [{ ...cancellation, day: 9 }]), undefined);
  const control = witnessed(a, b, false);
  const learned = witnessed(a, b);
  const replay = witnessed(a, b, true, keyOf(a));
  for (const book of [control, learned, replay]) {
    book.complete(date, [cancellation]);
    assert.deepEqual(book.receipts.map(r => r.outcome), ["broken", "broken"]);
  }
  assert.deepEqual(control.receipts, learned.receipts);
  assert.deepEqual(replay.receipts, learned.receipts);
  assert.deepEqual(control.updates, []);
  assert.deepEqual(learned.updates.map(u => u.delta), [-0.25, -0.1]);
  assert.deepEqual(replay.updates.map(u => u.delta), [0, -0.1]);
});

test("reciprocal plans still reserve and settle without a third turn", () => {
  const { a, b } = pair("plan");
  const book = witnessed(a, b);
  assert.equal(answerTime(a, b, ready), undefined);
  const date = reserve(a, b);
  assert.equal(date.closing, undefined);
  assert.equal(book.receipts.length, 0);
  assert.equal(book.complete(date, [arrival(a), arrival(b)]).length, 2);
  assert.deepEqual(book.receipts.map(r => r.outcome), ["together", "together"]);
});
