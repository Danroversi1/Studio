import assert from "node:assert/strict";
import { test } from "node:test";
import { cancellationBook } from "../../lib/rehearsal/cancellation-book";
import type { Choice } from "../../lib/rehearsal/evening-choice";
import { exchange, replacement } from "../../lib/rehearsal/evening-evidence";
import { answerTime, reserve } from "../../lib/rehearsal/intention-book";
import { keyOf, type Performance } from "../../lib/rehearsal/route-experience";

const request: Performance = { actor:"Sky", partner:"Lee", concern:"time", role:"initiator",
  day:6, kind:"home", move:"ask", intensity:80, committed:false };
const plan: Performance = { ...request, actor:"Lee", partner:"Sky", concern:"evening",
  role:"responder", move:"plan", intensity:100 };
const protect = (p: Performance, day: number): Choice =>
  ({ actor:p.actor, day, move:"protect", reason:"time takes priority", acceptsTomorrow:true });
const cancel = (p: Performance, day: number): Choice =>
  ({ actor:p.actor, day, move:"cancel", reason:"another priority", acceptsTomorrow:false });

function fixture(learn = true, omit?: string) {
  const book = cancellationBook(learn,omit);
  book.record(request);
  book.record(plan);
  book.observe(request,plan);
  const closing = answerTime(request,plan,{ available:true, strained:false, separate:false });
  const slot = { booking:reserve(request,plan,closing) };
  return { book, slot, broken:exchange(slot,[protect(request,7),cancel(plan,7)]) };
}

test("a broken date is known to both, but only the recipient learns immediately", () => {
  const { book, broken } = fixture();
  book.complete(broken);
  assert.deepEqual(book.receipts.map(r => [r.source.actor,r.day,r.outcome]),
    [["Sky",7,"broken"],["Lee",7,"broken"]]);
  assert.deepEqual(book.updates,[{ source:request, day:7, outcome:"broken", target:"route", delta:-0.25 }]);
  assert.deepEqual(book.ranks(request,8).evidence,[book.receipts[0]]);
  assert.deepEqual(book.ranks(plan,8).evidence,[]);
  assert.equal(book.pending(request,7),undefined);
  assert.throws(() => book.record({ ...request, day:12, move:"pause" }),/Private hesitation/);
  assert.deepEqual(book.acts,[request,plan]);
  assert.deepEqual(book.pending(request,60),{ source:plan, recipient:request, cancelled:7 });
  assert.deepEqual(book.costs(plan,60),[]);
  assert.equal(book.updates.length,1);
});

for (const [role,move,outcome,delta] of [
  ["initiator","ask","renewed",-0.125],
  ["initiator","plan","renewed",-0.125],
  ["initiator","pursue","apart",-0.25],
  ["responder","pause","postponed",-0.125],
  ["responder","offer",undefined,undefined],
] as const) {
  test(`first delivered ${role} ${move} closes the response link exactly once`, () => {
    const { book, broken } = fixture();
    book.complete(broken);
    if (role === "responder") book.record({ ...plan, day:10, role:"initiator", move:"ask" });
    const reply = { ...request, role, move, day:10, intensity:1 };
    book.record(reply);
    assert.deepEqual(book.reactions,[{ source:plan, recipient:request, cancelled:7, response:{ reply,outcome } }]);
    assert.equal(book.pending(request,11),undefined);
    assert.throws(() => book.record(reply),/Invalid witnessed move/);
    book.record({ ...request, day:14, move:"ask" });
    assert.deepEqual(book.updates.filter(u => u.source.actor === plan.actor),outcome ?
      [{ source:plan, day:10, outcome, target:"cancellation", delta }] : []);
    assert.deepEqual(book.routes().map(r => r.source),[request]);
    assert.ok(book.ranks(plan,15).ranks.every(r => r.after === Math.round(r.before*1e9)/1e9));
  });
}

test("a response must follow the cancellation and match its recipient, partner, frame and concern", () => {
  const { book, slot } = fixture();
  const moved = exchange(slot,[protect(request,7),
    { actor:plan.actor, day:7, move:"renegotiate", reason:"another priority", acceptsTomorrow:true }]);
  book.complete(moved);
  assert.deepEqual(book.reactions,[]);
  book.complete(exchange(replacement(moved),[protect(request,8),cancel(plan,8)]));
  book.record({ ...request, day:8 });
  book.record({ ...request, day:9, actor:"Finn" });
  book.record({ ...request, day:10, partner:"Finn" });
  book.record({ ...request, day:11, kind:"research" });
  book.record({ ...request, day:12, concern:"other" });
  book.record({ ...plan, day:13 });
  assert.equal(book.pending(request,14)?.cancelled,8);
  assert.equal(book.updates.length,1);
  book.record({ ...request, day:14 });
  assert.deepEqual(book.costs(plan,15).map(u => [u.source.day,u.day]),[[6,14]]);
});

test("two simultaneous cancellations never supply each other with a reaction", () => {
  const { book, slot } = fixture();
  book.complete(exchange(slot,[cancel(request,7),cancel(plan,7)]));
  book.record({ ...request, day:14 });
  book.record({ ...plan, day:14 });
  assert.deepEqual(book.receipts.map(r => r.outcome),["broken","broken"]);
  assert.deepEqual(book.reactions,[]);
  assert.deepEqual(book.updates,[]);
});

test("forged or repeated cancellation notices cannot create a second charge", () => {
  const { book, broken } = fixture();
  for (const patch of [{ to:"Finn" },{ booked:4 },{ day:9 }]) {
    const notices = structuredClone(broken.notices);
    Object.assign(notices[0],patch);
    assert.throws(() => book.complete({ ...broken, notices }),/Invalid delivery/);
  }
  assert.deepEqual(book.reactions,[]);
  assert.deepEqual(book.receipts,[]);
  book.complete(broken);
  assert.throws(() => book.complete(broken),/Unlinked evening/);
  assert.equal(book.reactions.length,1);
  assert.equal(book.updates.length,1);
});

test("the sender's cost is scoped to their original role and lasts only through receipt day plus 29", () => {
  const { book, slot } = fixture();
  book.complete(exchange(slot,[cancel(request,7),protect(plan,7)]));
  book.record({ ...plan, day:16, role:"initiator", move:"ask" });
  const next = { ...request, day:17 };
  assert.deepEqual(book.costs(next,16),[]);
  assert.deepEqual(book.costs(next,17),[{ source:request, day:16, target:"cancellation",
    outcome:"renewed", delta:-0.1 }]);
  for (const patch of [{ actor:"Finn" },{ partner:"Finn" },{ kind:"research" },
    { concern:"other" },{ role:"responder" }] as const)
    assert.deepEqual(book.costs({ ...next, ...patch },18),[]);
  assert.equal(book.costs(next,45).length,1);
  assert.deepEqual(book.costs(next,46),[]);
});

test("route and cancellation credits share one absolute 30-day cap per actor and concern", () => {
  const { book, broken } = fixture();
  book.complete(broken);
  book.record({ ...request, day:9, move:"pursue" });
  function kept(day: number) {
    const a: Performance = { ...plan, day, partner:"Finn", role:"initiator" };
    const b: Performance = { ...request, day, actor:"Finn", role:"responder", move:"plan" };
    book.record(a);
    book.record(b);
    book.complete(exchange({ booking:reserve(a,b) },[protect(a,day+1),protect(b,day+1)]));
  }
  kept(12);
  kept(22);
  kept(38);
  assert.deepEqual(book.updates.filter(u => u.source.actor === "Lee").map(u => [u.day,u.target,u.delta]),
    [[9,"cancellation",-0.25],[13,"route",0.15],[23,"route",0],[39,"route",0.25]]);
});

test("the control and single-lesson replay retain the same observations", () => {
  const on = fixture(), off = fixture(false), minus = fixture(true,keyOf(plan));
  for (const { book, broken } of [on,off,minus]) {
    book.complete(broken);
    book.record({ ...request, day:12 });
  }
  for (const { book } of [off,minus]) {
    assert.deepEqual(book.acts,on.book.acts);
    assert.deepEqual(book.receipts,on.book.receipts);
    assert.deepEqual(book.reactions,on.book.reactions);
    assert.deepEqual(book.costs(plan,13),[]);
  }
  assert.deepEqual(off.book.updates,[]);
  assert.deepEqual(on.book.updates.map(u => u.delta),[-0.25,-0.125]);
  assert.deepEqual(minus.book.updates,[on.book.updates[0],{ ...on.book.updates[1], delta:0 }]);
});
