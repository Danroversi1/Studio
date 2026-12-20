import assert from "node:assert/strict";
import test from "node:test";
import { sensitivity, type Plan } from "../../lib/rehearsal/sensitivity";

function synthetic(): Plan {
  const ctx = { actor: "A", situation: "inspection" };
  const aims = [{ id: "safety", weight: 1 }];
  return {
    firstDay: 1,
    actors: ["A"],
    opening: {
      seed: "fixed",
      policies: [{ ...ctx, prior: { wait: 0, verify: 0.21, conceal: 0.18 } }],
      decisions: [
        { ...ctx, id: "check", day: 2, action: "verify", aims },
        { ...ctx, id: "hold", day: 3, action: "conceal", fact: "fault", aims },
      ],
      witnesses: [
        { actor: "A", decision: "check", day: 2 },
        { actor: "A", decision: "hold", day: 3 },
      ],
      aims: [{ actor: "A", day: 1, id: "safety", wording: "Prevent a failure." }],
      observations: [
        { actor: "A", id: "fault", day: 1, outcome: "fault", text: "Sensor failed." },
        ...[5, 7].map((day) => ({
          actor: "A",
          id: "o" + day,
          day,
          outcome: "event" + day,
          text: "Private receipt.",
        })),
      ],
      probes: [{ ...ctx, id: "next", day: 8, fact: "fault" }],
    },
  };
}

test("Synthetic priors need two typical gains, one typical setback or one strong gain", () => {
  const plan = synthetic(),
    frozen = structuredClone(plan);
  const result = sensitivity(plan);
  const { rows } = result;
  const gains = rows.filter((r) => r.action === "conceal");
  assert.deepEqual(
    gains.map((r) => [r.scenario, r.needed, r.distinct, r.flips]),
    [
      ["typical", 2, 2, true],
      ["strong", 1, 2, true],
    ],
  );
  const cost = rows.find((r) => r.action === "verify" && r.scenario === "typical")!;
  assert.deepEqual([cost.needed, cost.flips, cost.off, cost.on], [1, true, "verify", "conceal"]);
  assert(rows.filter((r) => r.action === "wait").every((r) => !r.flips && r.distinct === 0));
  assert.deepEqual(plan, frozen);
  assert.doesNotMatch(JSON.stringify(result), /Sensor failed|Private receipt|Prevent a failure/);
  assert.deepEqual(sensitivity(frozen), result);
  plan.opening.policies[0].prior.verify = 0.8;
  const changed = sensitivity(plan);
  assert.notEqual(changed.openingHash, result.openingHash);
  const slow = changed.rows.filter((r) => r.action === "conceal");
  assert.equal(slow[0].needed, null);
  assert(slow[1].needed! > slow[1].distinct);
  assert(changed.rows.every((r) => !r.flips));
});

test("Count unique witnessed opportunities strictly before the probe and honor exclusions", () => {
  const plan = synthetic();
  const receipts = plan.opening.observations;
  receipts.push(
    { ...receipts[1], id: "copy", day: 6 },
    { ...receipts[1], id: "later", outcome: "separate", day: 8 },
  );
  receipts[2].exclusions = [{ decision: "hold", reason: "Different inspection." }];
  plan.opening.witnesses[0].day = 7;
  const { rows } = sensitivity(plan);
  const gains = rows.filter((r) => r.action === "conceal");
  assert.deepEqual(
    gains.map((r) => [r.distinct, r.flips]),
    [
      [1, false],
      [1, true],
    ],
  );
  assert(rows.filter((r) => r.action === "verify").every((r) => r.distinct === 0 && !r.flips));
  plan.opening.probes[0].fact = undefined;
  assert(!sensitivity(plan).rows.some((r) => r.action === "conceal"));
});

test("Even enough distinct receipts can fail to flip under the same-day cap or exploration", () => {
  const plan = synthetic();
  const o = plan.opening;
  o.policies[0].prior.verify = 0.26;
  o.observations[2].day = 5;
  const row = () => sensitivity(plan).rows.find((r) => r.action === "conceal" && r.scenario === "strong")!;
  assert.deepEqual([row().needed, row().distinct, row().flips], [2, 2, false]);
  o.observations[2].day = 6;
  assert.equal(row().flips, true);
  o.probes = Array.from({ length: 150 }, (_, i) => ({ ...o.probes[0], id: "draw-" + i }));
  const draws = sensitivity(plan).rows.filter((r) => r.exploring);
  assert(draws.length > 0 && draws.every((r) => !r.flips && r.on === r.off));
});

test("A missing cast member, policy, witness ledger or 30-day schedule never gets a synthetic default", () => {
  const p = synthetic();
  assert.throws(() => sensitivity({ ...p, actors: ["A", "B"] }), /probe/);
  assert.throws(() => sensitivity({ ...p, opening: { ...p.opening, policies: [] } }), /policy|prior/);
  assert.throws(() => sensitivity({ ...p, opening: { ...p.opening, witnesses: undefined! } }), /inputs/);
  p.opening.probes[0].day = 31;
  assert.throws(() => sensitivity(p), /schedule/);
});

test("Repeated news known before acting supplies no sensitivity opportunities", () => {
  const p = synthetic();
  for (const o of p.opening.observations) o.outcome = "fault";
  assert(sensitivity(p).rows.every((r) => r.distinct === 0 && !r.flips));
  delete p.opening.policies[0].prior.verify;
  assert.throws(() => sensitivity(p), /prior/);
});
