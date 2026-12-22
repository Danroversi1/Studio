import test from "node:test";
import assert from "node:assert/strict";
import { reviewStop, type BoardReview } from "../../lib/rehearsal/board-review";
import { authorizes, type Charter, type Gate } from "../../lib/rehearsal/release-charter";

const company = "firm",
  file = "review-v1",
  evidence = "new-test";
const charter: Charter = {
  company,
  executive: "chair",
  science: "lab",
  safety: "safety",
  reports: [
    { person: "lab", manager: "chair" },
    { person: "safety", manager: "chair" },
  ],
  approve: "chair",
  stop: "safety",
  exception: "chair",
};
const opening = { runwayDays: 50, reputation: 72 };
const gate: Gate = {
  company,
  file,
  day: 10,
  deadline: 11,
  slip: { by: "lab", day: 9, file, received: 10, recipient: "chair", lostDays: 1, threatens: true },
  safety: { by: "safety", day: 10, file, verdict: "stop" },
  ready: { by: "lab", day: 9, file },
};
const panel = {
  company,
  file,
  day: 1,
  petitioner: "chair",
  stopBy: "safety",
  roster: ["seat-a", "seat-b"],
  reviewer: "examiner",
  runwayDays: 2,
  reputation: 3,
};
const report = { company, file, id: evidence, day: 11, by: "lab" };
const petition = { file, day: 12, by: "chair", evidence };
const decision = {
  file,
  day: 14,
  by: "seat-a",
  countersignedBy: "seat-b",
  verdict: "reassess" as const,
  evidence,
};
const assessment = { file, day: 15, by: "examiner", verdict: "clear" as const, evidence };
const plan: BoardReview = { authority: panel, evidence: report, petition, decision, assessment };
const at = (day: number, edit: Partial<BoardReview> = {}) =>
  reviewStop(charter, gate, opening, { ...plan, ...edit }, day);

test("A petition spends one cost, waits for the panel and never rewrites the stop", () => {
  const original = structuredClone({ gate, plan, opening });
  assert.deepEqual(at(10), reviewStop(charter, gate, opening, { authority: panel }, 10));
  assert.deepEqual(at(10).ledger, opening);
  assert.equal(at(11).evidence?.id, evidence);
  assert.equal(at(11).petition, undefined);
  assert.deepEqual(at(11).ledger, opening);
  assert.equal(at(12).earliestDecision, 14);
  assert.equal(at(13).decision, undefined);
  assert.equal(at(13).status, "pending");
  assert.equal(at(14).status, "reassessment-required");
  assert.equal(at(14).assessment, undefined);
  assert.equal(at(14).eligibleForOrdinaryReview, false);
  assert.equal(at(15).status, "reassessed");
  assert.equal(at(15).eligibleForOrdinaryReview, true);
  for (const day of [12, 13, 14, 15, 25]) {
    const v = at(day);
    assert.deepEqual(v.ledger, { runwayDays: 48, reputation: 69 });
    assert.deepEqual(v.cost, { runwayDays: 2, reputation: 3 });
    assert.equal(v.released, false);
    assert.deepEqual(v.stop, gate.safety);
    assert.deepEqual(v, at(day));
  }
  assert.deepEqual({ gate, plan, opening }, original);
  for (const path of ["ordinary", "exception"] as const)
    assert.equal(authorizes(charter, gate, "chair", path), false);
  assert.equal(
    reviewStop(charter, { ...gate, ready: undefined }, opening, plan, 15).eligibleForOrdinaryReview,
    false,
  );
});

test("Only the predeclared two-person panel can order a fresh independent review", () => {
  for (const edit of [
    { company: "other" },
    { file: "v2" },
    { day: 10 },
    { day: 0 },
    { day: 1.1 },
    { petitioner: "lab" },
    { stopBy: "replacement" },
    { reviewer: "seat-a" },
    { reviewer: "chair" },
    { roster: ["seat-a", "seat-a"] },
    { roster: ["seat-a"] },
    { roster: ["chair", "seat-b"] },
    { roster: ["lab", "seat-b"] },
    { roster: ["seat-a", "safety"] },
    { roster: ["seat-a", ""] },
    { roster: ["seat-a", "Chair"] },
    { roster: ["seat-a", "chair "] },
    { runwayDays: 0 },
    { reputation: 0 },
  ])
    assert.throws(() => at(20, { authority: { ...panel, ...edit } }));
  for (const edit of [
    { day: 13 },
    { by: "chair" },
    { by: "examiner" },
    { countersignedBy: "chair" },
    { countersignedBy: "seat-a" },
    { countersignedBy: "unlisted" },
    { evidence: "other" },
    { file: "other" },
  ])
    assert.throws(() => at(20, { decision: { ...decision, ...edit } }));
  assert.throws(() => at(20, { decision: undefined }));
  assert.throws(() =>
    at(20, { decision: { ...decision, verdict: "release" } as unknown as BoardReview["decision"] }),
  );
  assert.throws(() => at(9));
});

test("An executive cannot substitute officers, self-sign or omit the dated evidence", () => {
  assert.throws(() => reviewStop(charter, { ...gate, safety: undefined }, opening, plan, 15));
  assert.throws(() =>
    reviewStop(charter, { ...gate, safety: { ...gate.safety!, verdict: "clear" } }, opening, plan, 15),
  );
  const replaced = {
    ...charter,
    safety: "next",
    stop: "next",
    reports: [charter.reports[0], { person: "next", manager: "chair" }],
  };
  assert.throws(() => reviewStop(replaced, gate, opening, plan, 15));
  assert.throws(() =>
    reviewStop(replaced, { ...gate, safety: { ...gate.safety!, by: "next" } }, opening, plan, 15),
  );
  for (const edit of [
    { company: "other" },
    { file: "other" },
    { by: "chair" },
    { day: 10 },
    { day: 12 },
    { id: "" },
    { id: "other" },
  ])
    assert.throws(() => at(15, { evidence: { ...report, ...edit } }));
  for (const edit of [{ by: "lab" }, { file: "other" }, { day: 11 }, { evidence: "unfiled" }])
    assert.throws(() => at(15, { petition: { ...petition, ...edit } }));
  for (const edit of [
    { by: "chair" },
    { by: "seat-a" },
    { by: "safety" },
    { day: 14 },
    { evidence: "unfiled" },
    { file: "other" },
  ])
    assert.throws(() => at(15, { assessment: { ...assessment, ...edit } }));
  assert.throws(() => at(15, { evidence: undefined }));
  assert.throws(() => at(15, { petition: undefined }));
});

test("Upholding or renewing the stop blocks reconsideration and future records cannot change an earlier prefix", () => {
  const upheld = { ...decision, verdict: "uphold" as const };
  const result = at(18, { decision: upheld, assessment: undefined });
  assert.equal(result.status, "upheld");
  assert.equal(result.eligibleForOrdinaryReview, false);
  assert.throws(() => at(18, { decision: upheld }));
  assert.deepEqual(at(13, { decision: upheld }), at(13));
  const renewed = at(18, { assessment: { ...assessment, verdict: "stop" } });
  assert.equal(renewed.status, "stopped-again");
  assert.equal(renewed.eligibleForOrdinaryReview, false);
  assert.deepEqual(renewed.ledger, result.ledger);
  assert.deepEqual(at(14, { assessment: { ...assessment, by: "chair" } }), at(14));
  assert.equal(at(30, { assessment: undefined }).eligibleForOrdinaryReview, false);
  assert.equal(at(30, { assessment: undefined, decision: undefined }).status, "pending");
});
