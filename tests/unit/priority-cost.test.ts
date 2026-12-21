import test from "node:test";
import assert from "node:assert/strict";
import { weightedReceipt } from "../../lib/rehearsal/priority-cost";
import type { Priority } from "../../lib/rehearsal/undertaking";
import type { ScopedAct } from "../../lib/rehearsal/situation-memory";
const a: ScopedAct = {
  id: "act",
  file: 19,
  day: 19,
  role: "requester",
  action: "verify",
  strict: true,
  explore: false,
  below: false,
  values: { wait: 0, verify: 0.2 },
  draw: 0.5,
  context: {
    actor: "a",
    partner: "b",
    role: "requester",
    request: null,
    version: "one",
    kind: "review",
    concern: "file",
  },
};
const copy = { id: "act", day: 23, usable: true, notice: { file: 19, due: 21, completed: 22 } };
const aims: Priority[] = [
  { actor: "a", day: 1, source: "x", weight: 90, serves: "evidence" },
  { actor: "a", day: 1, source: "y", weight: 100, serves: "timeliness" },
];
test("Only a received delay to the actor's own objective changes the evidence reward", () => {
  const privateOnly = weightedReceipt(a, copy, aims, false)!;
  assert.equal(privateOnly.reward, 0.473684211);
  assert.deepEqual(privateOnly, weightedReceipt(a, { ...copy, notice: undefined }, aims, true));
  const joint = weightedReceipt(a, copy, aims, true)!;
  assert.equal(joint.reward, -0.052631579);
  assert.ok(joint.lesson!.delta < 0 && privateOnly.lesson!.delta > 0);
  assert.equal(weightedReceipt(a, undefined, aims, true), undefined);
  assert.equal(weightedReceipt(a, { ...copy, usable: false }, aims, true)?.lesson?.delta, -0.05);
});
test("An earlier personal time priority is required. No partner or same-day substitution", () => {
  for (const extra of [{ actor: "b" }, { day: 19 }, { day: 20 }])
    assert.throws(() => weightedReceipt(a, copy, [aims[0], { ...aims[1], ...extra }], true), /objective/);
  assert.equal(weightedReceipt(a, copy, [aims[0]], false)?.reward, 1);
  assert.equal(weightedReceipt(a, copy, [aims[0], { ...aims[1], weight: 10 }], true)?.reward, 0.8);
  for (const patch of [{ day: 24 }, { id: "foreign" }])
    assert.throws(() => weightedReceipt(a, { ...copy, ...patch }, aims, true), /receipt/);
});
test("Saturation under a different objective must not hide a real lesson", () => {
  const result = weightedReceipt({ ...a, values: { verify: -1 } }, copy, aims, true);
  assert.equal(result?.lesson?.delta, 0.05);
});
