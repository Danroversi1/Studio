import test from "node:test";
import assert from "node:assert/strict";
import { GradedSample } from "../../lib/rehearsal/graded-sample";
import { branchTests, combinePairs, conditions, trialCounts } from "../../lib/rehearsal/trial-nine";
import type { Run, Step } from "../../lib/rehearsal/types";

const row = { reader: "reader", sender: "sender", first: "x", second: "y", third: "z" };
const sample = (i: number) => new GradedSample(i, row.reader, row.sender, row.second, row.third);

function fixture(i: number) {
  const draws = sample(i);
  const initial = draws.reading(row.reader, row.sender, row.first);
  const update = draws.update(row.reader, row.sender, row.second)!;
  const receipt = draws.repair(row.reader, row.sender, row.first, row.second);
  const step = (day: number, extra: Partial<Step>): Step => ({
    actor: row.reader, day, stress: 0, happiness: 0, through: null, burden: 0, response: "",
    shift: 0, changed: false, crossing: false, ...extra,
  });
  const contact = { partner: row.sender, trust: null, alert: 0.5 };
  const path: Run = { scenes: [], steps: [
    step(4, { receptions: [{ ...contact, day: 4, request: row.first, kind: "demand", reason: "",
      reading: initial < 0.4 ? "doubted" : "open", estimate: { doubt: 0.4, need: 0, repeated: 0, draw: initial } }] }),
    step(9, { answer: { kind: "hold", sender: row.sender, request: row.second, text: "", why: "",
      update: { basis: [], send: update < 0.5,
        communication: { habit: "check_first", demandDay: 4, slots: 3, baseSlots: 2, draw: update } } } }),
    step(12, { receptions: [{ ...contact, day: 12, request: row.second, kind: "gentle", originalDay: 4,
      accepted: receipt < 0.6, repair: { original: row.first, chance: 0.6, draw: receipt, suppressed: false } }] }),
  ] };
  return { path, outcomes: [initial < 0.4, update < 0.5, receipt < 0.6] };
}

test("An indexed path is reusable only if all three draw decisions agree", () => {
  const first = fixture(0);
  const tests = branchTests(first.path, row, sample(0));
  assert.equal(tests.length, 3);
  const combos = new Set();
  for (let i = 0; i < 20000; i += 100) {
    const { outcomes } = fixture(i);
    combos.add(JSON.stringify(outcomes));
    assert.equal(tests.every(t => t(sample(i))), outcomes.every((x, k) => x === first.outcomes[k]));
  }
  assert.equal(combos.size, 8);
  first.path.steps[1].answer!.update!.communication!.draw += 0.00001;
  assert.throws(() => branchTests(first.path, row, sample(0)), /draw changed/);
});

test("A trial needs all 100 report pairs and quiet indices, and distinct reports on both sides", () => {
  const pairs = Array.from({ length: 100 }, (_, cell) => ({
    cell,
    summarized: conditions.map(condition => ({
      condition, tally: { ...trialCounts(), runs: cell < 36 ? 656 : 655 }, first: trialCounts(),
      chains: [] as number[], fresh: 1, ledger: String(cell),
    })),
  }));
  assert.equal(combinePairs(pairs)[0].tally.runs, 65536);
  assert.throws(() => combinePairs(pairs.slice(1)), /Incomplete/);
  const record = (i: number) => {
    const arm = pairs[i % 100].summarized[0];
    arm.chains.push(i);
    arm.tally.complete++;
  };
  record(100);
  record(101);
  assert.equal(combinePairs(pairs)[0].passed, false);
  record(110);
  assert.equal(combinePairs(pairs)[0].passed, true);
  assert.equal(combinePairs(pairs)[0].primary?.complete, 0);
  record(110);
  assert.throws(() => combinePairs(pairs), /Incomplete/);
});
