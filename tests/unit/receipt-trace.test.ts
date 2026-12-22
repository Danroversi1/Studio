import assert from "node:assert/strict";
import test from "node:test";
import { explainRecall } from "../../lib/rehearsal/receipt-trace";
import { recall, type Lesson, type Situation } from "../../lib/rehearsal/situation-memory";

const source: Situation = {
  actor: "private-actor",
  partner: "private-contact",
  concern: "private-concern",
  version: "private-report",
  role: "partner",
  request: "verify",
  kind: "documentary-check",
};
const target = { ...source, concern: "next", version: "new" };
const prior = { verify: 0.2, wait: 0.21, confront: 0 };
function lesson(change: Partial<Lesson> = {}): Lesson {
  return {
    id: "private-id",
    file: 2,
    day: 5,
    context: source,
    action: "verify",
    role: "partner",
    delta: 0.05,
    before: 0.2,
    after: 0.25,
    late: false,
    usable: true,
    ...change,
  };
}
const explain = (items: Lesson[]) => explainRecall(prior, items, target, 19, "verify", "wait");

test("A personal trace ranks signed gap effects with deterministic ties and no private keys", () => {
  const items = [
    lesson({ day: 6, file: 3, delta: -0.01, usable: false }),
    lesson({ day: 5, file: 1, action: "wait", delta: -0.05, usable: false }),
    lesson({ day: 12, file: 9, late: true }),
    lesson(),
    lesson({ day: 11, file: 8, action: "confront" }),
    lesson({ day: 13, file: 10, delta: 0 }),
  ];
  const before = structuredClone(items);
  const trace = explain(items);
  assert.deepEqual(items, before);
  assert.deepEqual(
    trace.entries.map((e) => e.file),
    [9, 1, 2, 3],
  );
  assert.deepEqual(
    trace.entries.map((e) => e.weight),
    [2 ** -0.5, 0.5, 0.5, 2 ** -(13 / 14)],
  );
  assert.deepEqual(
    trace.entries.map((e) => e.effect),
    [0.05 * 2 ** -0.5, 0.025, 0.025, -0.01 * 2 ** -(13 / 14)],
  );
  assert.doesNotMatch(JSON.stringify(trace), /private|context|role|partner|request|kind|version|late/);
  assert.deepEqual(explain([...items].reverse()), trace);
  const actual = recall(prior, items, target, 19);
  assert.equal(trace.base, prior.verify - prior.wait);
  assert.equal(trace.gap, actual.verify! - actual.wait!);
  assert.equal(trace.entries.reduce((v, e) => v + e.effect, trace.base) + trace.residual, trace.gap);
});

test("A trace excludes other people, incoming request types, roles, issues with only one new key and future information", () => {
  const invalid: Partial<Situation>[] = [
    { actor: "someone" },
    { partner: "someone" },
    { kind: "other" },
    { request: "confront" },
    { role: "requester", request: null },
    { concern: target.concern },
    { version: target.version },
    target,
  ];
  const items = invalid.map((change) => lesson({ context: { ...source, ...change } }));
  assert.deepEqual(explain([...items, lesson({ day: 19 }), lesson({ day: 20 })]), explain([]));
  assert.throws(() => explain([lesson({ role: "requester" })]), /Unbound/);
  assert.throws(() => explainRecall(prior, [], target, 19, "verify", "verify"));
  assert.throws(() => explainRecall(prior, [], target, 19, "verify", "conceal"));
});

test("The final clamp is recorded separately from the unrounded contribution", () => {
  const trace = explainRecall({ verify: 0.99, wait: 0.5 }, [lesson()], target, 19, "verify", "wait");
  assert.equal(trace.entries[0].effect, 0.025);
  assert.equal(trace.gap, 0.5);
  assert.ok(Math.abs(trace.residual + 0.015) < 1e-12);
});
