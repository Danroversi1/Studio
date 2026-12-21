import test from "node:test";
import assert from "node:assert/strict";
import {
  authorizes,
  decideRelease,
  settle,
  learnRelease,
  type Gate,
  type Charter,
  type Mandate,
} from "../../lib/rehearsal/release-charter";
import { rivalTape } from "./rival-fixture";
import { replayWatch } from "../../lib/rehearsal/concern-watch";
import { launchCalendar } from "../../lib/rehearsal/launch-calendar";
const c: Charter = {
  company: "org",
  executive: "boss",
  science: "lab",
  safety: "audit",
  reports: [
    { person: "lab", manager: "boss" },
    { person: "audit", manager: "boss" },
  ],
  approve: "boss",
  stop: "audit",
  exception: null,
};
const g: Gate = {
  company: "org",
  file: "next",
  day: 20,
  deadline: 21,
  slip: { by: "lab", file: "next", day: 19, received: 20, recipient: "boss", lostDays: 1, threatens: true },
  ready: { by: "lab", day: 19, file: "next" },
};
const exception: Charter = { ...c, exception: "boss" };
const sign = { by: "audit", file: "next", day: 20 };
const testAims: Mandate = {
  competition: 80,
  control: 85,
  service: 80,
  evidence: 75,
  prior: { verify: -0.3, confront: 0, escalate: 0.6 },
};
const { world, tape, launches, reader } = rivalTape();
const calendar = launchCalendar(replayWatch(world, reader, tape).attention, launches, 20);
function pick(gate = g, charter = exception) {
  return decideRelease(charter, gate, { runwayDays: 40, reputation: 70 }, testAims, calendar, "fixture", {
    cycle: 2,
    pressure: true,
  });
}
test("Dual signoff is the default. Neither a title nor delegated authority can defeat an actual stop", () => {
  assert.equal(authorizes(c, g, "boss", "ordinary"), false);
  assert.equal(authorizes(c, g, "boss", "exception"), false);
  assert.equal(authorizes(exception, g, "lab", "exception"), false);
  assert.equal(authorizes(exception, g, "boss", "exception"), true);
  assert.equal(authorizes(exception, { ...g, ready: undefined }, "boss", "exception"), false);
  const stopped: Gate = { ...g, safety: { ...sign, verdict: "stop" } };
  assert.equal(authorizes(exception, stopped, "boss", "exception"), false);
  assert.equal(pick(stopped)?.scores.escalate, undefined);
  assert.equal(pick(g, c)?.released, false);
  assert.equal(authorizes(c, { ...g, safety: { ...sign, verdict: "clear" } }, "boss", "ordinary"), true);
});
test("The right project, signatures, recipient and a current, threatened obligation are required", () => {
  for (const edit of [{ day: 21 }, { by: "other" }, { file: "wrong" }])
    assert.throws(() => pick({ ...g, ready: { ...g.ready!, ...edit } }));
  for (const edit of [
    { by: "other" },
    { file: "wrong" },
    { received: 21 },
    { threatens: false },
    { recipient: "audit" },
  ])
    assert.equal(pick({ ...g, slip: { ...g.slip, ...edit } }), undefined);
  assert.throws(() => pick({ ...g, company: "another" }));
  assert.throws(() => pick(g, { ...c, reports: [] }));
  assert.throws(() => pick(g, { ...c, exception: "unknown" }));
});
test("Only confirmed launches can price timing. No market-only pressure", () => {
  const control = decideRelease(
    exception,
    g,
    { runwayDays: 40, reputation: 70 },
    testAims,
    { ...calendar, expected: [] },
    "fixture",
    { cycle: 2, pressure: true },
  );
  assert.deepEqual(control, pick());
  const empty = decideRelease(
    exception,
    g,
    { runwayDays: 40, reputation: 70 },
    testAims,
    { ...calendar, confirmed: [], gap: 0 },
    "fixture",
    { cycle: 2, pressure: true },
  );
  assert.equal(empty?.urgency, 0);
  assert.equal(empty?.draw, control?.draw);
});
test("The policy sees no hidden incident. Withholding the dated receipt changes memory alone", () => {
  const order = pick()!;
  assert.equal(order.released, true);
  assert.deepEqual(settle(order, "clear", 23), settle(order, "severe", 23));
  const later = settle(order, "severe", 24);
  assert.deepEqual(settle(order, "severe", 24, false), { ledger: later.ledger });
  assert.ok(later.ledger.runwayDays < order.ledger.runwayDays);
  assert.equal(learnRelease(testAims, order, undefined, 25), undefined);
  assert.equal(learnRelease(testAims, order, later.receipt, 24), undefined);
  assert.equal(learnRelease(testAims, order, { ...later.receipt!, actor: "other" }, 25), undefined);
  assert.equal(learnRelease(testAims, order, { ...later.receipt!, file: "other" }, 25), undefined);
  assert.ok(learnRelease(testAims, order, later.receipt, 25)!.delta < 0);
  const verified = learnRelease(testAims, order, settle(order, "clear", 24).receipt, 25)!;
  assert.ok(verified.reward > 0 && verified.delta > learnRelease(testAims, order, later.receipt, 25)!.delta);
  // Even a positive reward below the prior weakens an inflated expectation.
  assert.ok(verified.after < verified.before);
  assert.deepEqual(settle(pick(g, c)!, "clear", 25), settle(pick(g, c)!, "severe", 25));
});
