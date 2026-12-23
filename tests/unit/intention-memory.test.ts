import assert from "node:assert/strict";
import { test } from "node:test";
import { memory } from "../../lib/rehearsal/intention-memory";
import type { Owner, Performance } from "../../lib/rehearsal/route-experience";

const day = 27;
const caller: Owner = { actor: "Ada", partner: "Bo", concern: "time", kind: "home", role: "initiator" };
const reply: Owner = { actor: "Bo", partner: "Ada", concern: "evening", kind: "home", role: "responder" };
const peer: Owner = { actor: "Cy", partner: "Bo", concern: "method", kind: "research", role: "initiator" };
const researcher: Owner = { actor: "Bo", partner: "Cy", concern: "check", kind: "research", role: "responder" };

function opening(owner: Owner, when = day): Performance {
  return { ...owner, day: when, intensity: 65, committed: false,
    move: owner.role === "initiator" ? "ask" : owner.kind === "home" ? "plan" : "test" };
}

test("the four recordings bind to their original speakers independently in every replay", () => {
  const queues = [memory(14), memory(14)];
  const slots = [[caller, "plan"], [reply, "offer"], [peer, "challenge"], [researcher, "ask"]] as const;
  for (const q of queues) for (const [owner] of slots) q.form(opening(owner));
  for (const [owner, move] of slots) {
    assert.deepEqual(queues[0].take(owner, day + 1, true), { owner, move, origin: day, through: day + 14 });
  }
  assert.deepEqual(queues[1].log.map(l => l.event), ["formed", "formed", "formed", "formed"]);
  assert.equal(queues[1].take(reply, day + 2, true)?.move, "offer");
});

test("every part of the original scope must match before a turn consumes the recording", () => {
  const q = memory(14);
  q.form(opening(caller));
  const changes: Partial<Owner>[] = [
    { actor: "Dee" }, { partner: "Cy" }, { concern: "work" }, { kind: "research" }, { role: "responder" },
  ];
  for (const change of changes) assert.equal(q.take({ ...caller, ...change }, day + 1, true), undefined);
  assert.equal(q.log.length, 1);
  assert.equal(q.take({ ...caller }, day + 2, true)?.move, "plan");
});

test("a busy turn preserves the intention through day 14, even across the month boundary", () => {
  const q = memory(14);
  q.form(opening(reply));
  assert.equal(q.take(reply, day, true), undefined);
  for (let d = day + 1; d <= day + 14; d++) {
    q.tick(d, () => true);
    assert.equal(q.take(reply, d, false), undefined);
  }
  assert.equal(q.take(reply, day + 14, true)?.move, "offer");
  assert.equal(q.take(reply, day + 14, true), undefined);
  q.tick(day + 15, () => true);
  assert.deepEqual(q.log.map(l => [l.event, l.day]), [["formed", day], ["used", day + 14]]);
});

test("day 15 expires the intention exactly once with or without a conversation", () => {
  for (const quiet of [true, false]) {
    const q = memory(14);
    q.form(opening(peer));
    q.tick(day + 14, () => true);
    assert.equal(q.log.length, 1);
    if (quiet) q.tick(day + 15, () => true);
    else assert.equal(q.take(peer, day + 15, true), undefined);
    q.tick(day + 16, () => true);
    assert.equal(q.take(peer, day + 16, true), undefined);
    assert.deepEqual(q.log.map(l => [l.event, l.day]), [["formed", day], ["expired", day + 15]]);
  }
});

test("the repair comparator gives each speaker only the day after the opening", () => {
  const q = memory(1);
  q.form(opening(caller));
  q.form(opening(reply));
  assert.equal(q.take(caller, day, true), undefined);
  assert.equal(q.take(caller, day + 1, true)?.through, day + 1);
  assert.equal(q.take(reply, day + 1, false), undefined);
  q.tick(day + 2, () => true);
  assert.equal(q.take(reply, day + 2, true), undefined);
  assert.deepEqual(q.log.slice(2).map(l => l.event), ["used", "expired"]);
});

test("resolving an outcome removes both directions and leaves other pairs and frames alone", () => {
  const q = memory(14);
  const otherPair = { ...caller, partner: "Dee" };
  const otherFrame: Owner = { ...caller, kind: "research", concern: "sample" };
  for (const owner of [caller, reply, otherPair, otherFrame]) q.form(opening(owner));
  q.resolve("home", reply.actor, caller.actor, day + 1);
  q.resolve("home", caller.actor, reply.actor, day + 2);
  assert.equal(q.take(caller, day + 2, true), undefined);
  assert.equal(q.take(reply, day + 2, true), undefined);
  assert.deepEqual(q.log.slice(4).map(l => [l.event, l.day]), [["resolved", day + 1], ["resolved", day + 1]]);
  assert.equal(q.take(otherPair, day + 2, true)?.move, "plan");
  assert.equal(q.take(otherFrame, day + 2, true)?.move, "challenge");
});

test("an inactive concern cannot revive later or erase the other person's intention", () => {
  const q = memory(14);
  q.form(opening(peer));
  q.form(opening(researcher));
  q.tick(day + 1, o => o.concern !== peer.concern);
  q.tick(day + 2, () => true);
  assert.equal(q.take(peer, day + 2, true), undefined);
  assert.equal(q.take(researcher, day + 2, true)?.move, "ask");
  assert.deepEqual(q.log.slice(2).map(l => l.event), ["inactive", "used"]);
});

test("a later exchange cannot refresh a pending, used or expired recording", () => {
  const q = memory(14);
  q.form(opening(caller));
  q.form(opening(reply));
  assert.throws(() => q.form(opening(caller, day + 1)), /Repeated opening/);
  assert.equal(q.take(caller, day + 2, true)?.through, day + 14);
  assert.throws(() => q.form(opening(caller, day + 3)), /Repeated opening/);
  assert.equal(q.take(caller, day + 4, true), undefined);
  q.tick(day + 15, () => true);
  assert.throws(() => q.form(opening(reply, day + 16)), /Repeated opening/);
  assert.deepEqual(q.log.map(l => l.event), ["formed", "formed", "used", "expired"]);
});
