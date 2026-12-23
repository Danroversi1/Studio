import assert from "node:assert/strict";
import { test } from "node:test";
import { experience, posterior } from "../../lib/rehearsal/evening-book";
import type { Choice } from "../../lib/rehearsal/evening-choice";
import { attendance, due, exchange, replacement, witnessed, type Slot } from "../../lib/rehearsal/evening-evidence";
import { answerTime, reserve } from "../../lib/rehearsal/intention-book";
import { keyOf, type Performance } from "../../lib/rehearsal/route-experience";

function fixture() {
  const a: Performance = { actor:"Sky", partner:"Lee", concern:"time", role:"initiator",
    day:6, kind:"home", move:"ask", intensity:80, committed:false };
  const b: Performance = { ...a, actor:"Lee", partner:"Sky", concern:"evening", role:"responder",
    move:"plan", intensity:20 };
  const closing = answerTime(a,b,{ available:true, strained:false, separate:false });
  const slot: Slot = { booking:reserve(a,b,closing) };
  function ledger(learn = true, omit?: string) {
    const book = experience(learn,omit);
    book.record(a);
    book.record(b);
    book.observe(a,b);
    return book;
  }
  return { a,b,slot,ledger };
}

function protect(p: Performance, day: number, acceptsTomorrow = true): Choice {
  return { actor:p.actor, day, move:"protect", reason:"time takes priority", acceptsTomorrow };
}
function move(p: Performance, day: number): Choice {
  return { actor:p.actor, day, move:"renegotiate", reason:"another priority", acceptsTomorrow:true };
}
function cancel(p: Performance, day: number): Choice {
  return { actor:p.actor, day, move:"cancel", reason:"a separate plan", acceptsTomorrow:false };
}

test("a delivered proposal and assent move the appointment without issuing credit or recording arrivals", () => {
  const { a,b,slot,ledger } = fixture();
  const book = ledger();
  const change = exchange(slot,[protect(a,7),move(b,7)]);
  assert.deepEqual(change.notices,[
    { from:"Lee", to:"Sky", booked:6, day:7, act:"proposed", reason:"another priority", next:8 },
    { from:"Sky", to:"Lee", booked:6, day:7, act:"agreed", next:8 },
  ]);
  assert.equal(witnessed(change),"moved");
  assert.deepEqual(attendance(change),[]);
  assert.deepEqual(book.complete(change),[]);
  assert.deepEqual(book.receipts,[]);
  assert.deepEqual(book.updates,[]);
  const slot2 = replacement(change);
  assert.equal(due(slot),7);
  assert.equal(due(slot2),8);
  const kept = exchange(slot2,[protect(a,8),protect(b,8)]);
  assert.equal(witnessed(kept),"together");
  assert.deepEqual(attendance(kept).map(v => [v.actor,v.day,v.act]),[["Sky",8,"attended"],["Lee",8,"attended"]]);
  const credits = book.complete(kept);
  assert.equal(credits[0].source,a);
  assert.equal(credits[1].source,b);
  assert.deepEqual(credits.map(u => [u.day,u.outcome,u.delta]),[[8,"together",0.25],[8,"together",0.1]]);
  assert.equal(posterior(book,a,8).evidence.length,0);
  assert.deepEqual(posterior(book,a,9).evidence,[book.receipts[0]]);
  assert.throws(() => book.complete(kept),/Unlinked evening/);
  assert.equal(book.updates.length,2);
});

test("a later cancellation credits the original actors only when delivered and omission preserves the observations", () => {
  const { a,b,slot,ledger } = fixture();
  const change = exchange(slot,[move(a,7),protect(b,7)]);
  const cancelled = exchange(replacement(change),[protect(a,8),cancel(b,8)]);
  assert.deepEqual(cancelled.notices,[
    { from:"Lee", to:"Sky", booked:6, day:8, act:"cancelled", reason:"a separate plan" },
  ]);
  assert.equal(witnessed(cancelled),"broken");
  assert.deepEqual(attendance(cancelled).map(v => [v.actor,v.act]),[["Lee","cancelled"]]);
  const off = ledger(false), on = ledger(), minus = ledger(true,keyOf(a));
  for (const book of [off,on,minus]) {
    book.complete(change);
    book.complete(cancelled);
    assert.deepEqual(book.receipts.map(r => [r.day,r.outcome]),[[8,"broken"],[8,"broken"]]);
  }
  assert.deepEqual(off.receipts,on.receipts);
  assert.deepEqual(on.receipts,minus.receipts);
  assert.deepEqual(off.updates,[]);
  assert.deepEqual(on.updates.map(u => u.delta),[-0.25,-0.1]);
  assert.deepEqual(minus.updates.map(u => u.delta),[0,-0.1]);
});

test("declining a new time gives no evidence of cancellation or attendance", () => {
  const { a,b,slot,ledger } = fixture();
  const decline = exchange(slot,[protect(a,7,false),move(b,7)]);
  assert.equal(witnessed(decline),"declined");
  assert.deepEqual(decline.notices.map(n => n.act),["proposed","declined"]);
  assert.deepEqual(attendance(decline),[]);
  assert.throws(() => replacement(decline),/No agreed replacement/);
  const book = ledger();
  assert.deepEqual(book.complete(decline),[]);
  assert.deepEqual(book.receipts,[]);
});

test("an undeliverable private choice cannot supply the partner with evidence", () => {
  const { a,b,slot,ledger } = fixture();
  const missing: Choice = { actor:a.actor, day:7, move:"unavailable", reason:"no delivery", acceptsTomorrow:false };
  for (const other of [protect(b,7),move(b,7),cancel(b,7)]) {
    const e = exchange(slot,[missing,other]);
    assert.deepEqual(e.notices,[]);
    assert.equal(witnessed(e),"unknown");
    assert.deepEqual(attendance(e),[]);
    const book = ledger();
    assert.deepEqual(book.complete(e),[]);
    assert.deepEqual(book.receipts,[]);
  }
});

test("the choices resolve before travel and concurrent requests yield just one move", () => {
  const { a,b,slot } = fixture();
  const both = exchange(slot,[move(a,7),move(b,7)]);
  assert.deepEqual(both.notices.map(n => [n.from,n.act]),[["Sky","proposed"],["Lee","agreed"]]);
  const conflict = exchange(slot,[cancel(a,7),move(b,7)]);
  assert.deepEqual(conflict.notices.map(n => n.act),["cancelled"]);
  assert.throws(() => exchange(replacement(both),[move(a,8),protect(b,8)]),/Invalid move/);
});

test("altered messages, identities, reasons, dates and copied original acts fail before any credit", () => {
  const { a,b,slot,ledger } = fixture();
  const e = exchange(slot,[protect(a,7),move(b,7)]);
  const book = ledger();
  assert.throws(() => exchange(slot,[protect(b,7),move(a,7)]),/Wrong participants/);
  assert.throws(() => exchange(slot,[protect(a,8),move(b,8)]),/Wrong participants/);
  assert.throws(() => book.complete(structuredClone(e)),/Unlinked evening/);
  for (const patch of [{to:"Sam"},{from:"Sam"},{booked:5},{next:9},{reason:"I need more time"}]) {
    const notices = structuredClone(e.notices);
    Object.assign(notices[0],patch);
    assert.throws(() => book.complete({ ...e, notices }),/Invalid delivery/);
  }
  assert.throws(() => replacement({ ...e, notices:e.notices.slice(0,1) }),/Invalid delivery/);
  assert.throws(() => witnessed({ ...e, day:8 }),/Invalid delivery/);
  assert.deepEqual(book.receipts,[]);
  assert.deepEqual(book.updates,[]);
});

test("the replacement must follow the exact witnessed change in this ledger", () => {
  const { a,b,slot,ledger } = fixture();
  const book = ledger();
  const e = exchange(slot,[protect(a,7),move(b,7)]);
  const kept = exchange(replacement(e),[protect(a,8),protect(b,8)]);
  assert.throws(() => book.complete(kept),/Unlinked evening/);
  book.complete(e);
  assert.throws(() => book.complete(e),/Unlinked evening/);
  assert.throws(() => book.complete(exchange(slot,[protect(a,7),protect(b,7)])),/Unlinked evening/);
  const other = replacement(exchange(slot,[move(a,7),protect(b,7)]));
  assert.throws(() => book.complete(exchange(other,[protect(a,8),protect(b,8)])),/Unlinked evening/);
  const stale = structuredClone(kept.slot);
  stale.change![1].booked = 5;
  assert.throws(() => due(stale),/Unverified replacement/);
  assert.deepEqual(book.receipts,[]);
  assert.equal(book.complete(kept).length,2);
});
