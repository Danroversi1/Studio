import assert from "node:assert/strict";
import test from "node:test";
import { practice, type Participant, type Practice } from "../../lib/rehearsal/report-practice";
import { bind, type ScopedAct } from "../../lib/rehearsal/situation-memory";
import {
  booking,
  complete,
  desk,
  issue,
  observe,
  records,
  shift,
  type Booking,
  type Intervention,
} from "../../lib/rehearsal/workload";
import { checkCost, continuation, costAt } from "../../lib/rehearsal/cost-trial";

function opening(): Practice {
  const person = (actor: string): Participant => ({
    actor,
    concern: "private-" + actor,
    through: 30,
    days: [1],
    source: "dated",
    prior: { wait: 0, verify: 0.5 },
  });
  return { report: "synthetic", start: 5, end: 30, requester: person("left"), partner: person("right") };
}
function example() {
  const o = opening();
  const pair = issue(o, 0, 19, []);
  assert.equal(pair.length, 2);
  const [a, b] = pair;
  a.action = "verify";
  b.context.request = "verify";
  b.action = "verify";
  const job: Booking = { lane: "check", due: 21 };
  return { o, pair, a, b, job };
}
test("A booking moves only when service times and desks coincide, under either route", () => {
  const { pair, a, b, job } = example();
  assert.equal(desk(pair, job).completed, 22);
  assert.equal(desk(pair, { ...job, due: 22 }).completed, 22);
  assert.equal(desk(pair, { ...job, lane: "citation" }).completed, 21);
  a.action = "confront";
  b.context.request = "confront";
  b.action = "wait";
  assert.equal(desk(pair, { lane: "citation", due: 22 }).completed, 23);
  a.action = "wait";
  assert.equal(desk([a], job).completed, 21);
  assert.throws(() => desk(pair, job));
  a.action = "verify";
  assert.throws(() => desk(pair, job));
  assert.deepEqual(booking("sample", 0, 19), booking("sample", 63, 19));
});
test("The recipient learns only from the delivered record, one capped update even for a double loss", () => {
  const { pair, a, job } = example();
  const visible = records(pair, job, true),
    empty = records(pair, job, false);
  assert.deepEqual(visible.requester, {
    id: a.id,
    usable: true,
    day: 23,
    notice: { file: 19, due: 21, completed: 22 },
  });
  assert.doesNotMatch(JSON.stringify(visible), /private|stress|prior|lane|choice|actor|belief|draw/);
  assert.equal(observe(a, visible.requester)?.delta, -0.05);
  assert.equal(observe(a, empty.requester)?.delta, -0.05);
  assert.throws(() => observe(a, visible.partner));
  assert.throws(() => observe(a, { ...visible.requester!, day: 19 }));
  const hidden = records(pair, job, true, { role: "requester", remove: "notice" });
  const noConflict = records(pair, { ...job, lane: "citation" }, true);
  assert.deepEqual(hidden.requester, noConflict.requester);
  assert.deepEqual(visible.partner, hidden.partner);
  assert.equal(observe(a, hidden.requester)?.delta, 0.04);
  const lost = records(pair, job, true, { role: "requester", remove: "copy" });
  assert.equal(observe(a, lost.requester), undefined);
  assert.deepEqual(lost.partner, visible.partner);
});
test("Different circumstances unknown to a requester cannot change the credited notice-free reading", () => {
  const { a, b, pair, job } = example();
  const control: Intervention = { role: "requester", remove: "notice" };
  const first = records(pair, job, true, control);
  b.action = "wait";
  b.values = { wait: 0.85, verify: 0.2 };
  const second = records(pair, job, true, control);
  assert.notDeepEqual(first.partner, second.partner);
  assert.deepEqual(observe(a, first.requester), observe(a, second.requester));
});
test("Both issues use distinct keys and only the actor's earlier evidence", () => {
  const o = opening(),
    early = { ...o, end: 18 };
  const h = bind(early, practice(early, 0, "neutral"));
  const path = continuation(o, 0, h);
  for (const x of [...path.first, ...path.next]) {
    assert.ok(x.day === x.file + Number(x.role === "partner"));
    assert.notEqual(o[x.role].concern, x.context.concern);
  }
  assert.notEqual(path.first[0].context.concern, path.next[0].context.concern);
  assert.notEqual(path.first[0].context.version, path.next[0].context.version);
  assert.ok(path.result.lessons.every((l) => l.day === 23));
  assert.deepEqual(issue(o, 0, 19, [...h.lessons, ...path.result.lessons]), path.first);
  assert.deepEqual(costAt(o, 0), costAt(o, 0));
});

function fixture() {
  const { o, pair, a, b, job } = example();
  const newAct = (original: ScopedAct, action: "verify" | "confront", score: number): ScopedAct => ({
    ...original,
    strict: true,
    below: false,
    explore: false,
    action,
    values: { wait: 0, confront: score, verify: 0.25 },
  });
  const first = [
    newAct(a, "confront", 0.26),
    { ...b, context: { ...b.context, request: "confront" as const } },
  ];
  const make = (c?: Intervention) => {
    const copies = records(first, { ...job, lane: "citation" }, true, c);
    const lessons = first.flatMap((actor) => {
      const l = observe(actor, copies[actor.role]);
      return l && !(c?.remove === "credit" && c.role === actor.role) ? [l] : [];
    });
    const on = !c;
    const next = issue(o, 0, 24, []);
    next[0] = newAct(next[0], on ? "verify" : "confront", on ? 0.21 : 0.26);
    if (next.length === 2) next[1].context.request = next[0].action;
    return {
      first: structuredClone(first),
      result: { job: { ...job, lane: "citation" as const }, completed: 22, copies, lessons },
      next,
      last: complete(o, 0, 24, next),
    };
  };
  return { make, score: (replay = make) => checkCost(make(), "requester", replay) };
}
test("A witnessed cost must change the next choice under all three controls", () => {
  const { make, score } = fixture();
  assert.equal(score()?.reason, "isolated");
  for (const remove of ["notice", "copy", "credit"] as const) {
    assert.throws(() =>
      score((c) => {
        const v = make(c);
        if (c?.remove === remove) v.first[1].draw = 0.77;
        return v;
      }),
    );
  }
  assert.equal(
    score((c) => {
      const v = make(c);
      if (c?.remove === "notice") v.next[0].strict = false;
      return v;
    })?.reason,
    "not isolated",
  );
  assert.throws(() =>
    score((c) => {
      const v = make(c);
      if (c?.remove === "notice") delete v.result.copies.partner;
      return v;
    }),
  );
});
test("Do not count an empty packet, exploratory opportunity or ambiguous initial change as evidence", () => {
  const { make } = fixture();
  const a = make();
  a.result.copies.requester!.usable = false;
  assert.equal(checkCost(a, "requester", make)?.reason, "also empty");
  const b = make();
  b.next[0].explore = true;
  assert.equal(checkCost(b, "requester", make)?.reason, "exploration unavailable");
  const other = structuredClone(b.first);
  other[0].action = "verify";
  other[0].strict = false;
  assert.equal(shift(1, b.first, other), "ambiguous");
});
