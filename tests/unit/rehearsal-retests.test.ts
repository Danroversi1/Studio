import assert from "node:assert/strict";
import test from "node:test";
import { pairedVerdict } from "../../lib/rehearsal/paired-findings";
import { retests, pairedEdition, type RetestRequest } from "../../lib/rehearsal/retests";

const request: RetestRequest = { id: "first", actor: "A", subject: "s0", day: 1 };

test("The blind comparison is stable across requesters, request order, retries and unrelated subjects", () => {
  const second = { ...request, id: "second", actor: "B" };
  const later = { ...request, day: 2, id: "again" };
  const all = [request, second, later, { ...second, id: "separate", subject: "s1" }];
  const saved = structuredClone(all);
  const [shared, other] = retests("example", 1, all);
  assert.deepEqual(all, saved);
  assert.deepEqual(retests("example", 1, all.slice().reverse()), [shared, other]);
  assert.equal(shared.requests.length, 3);
  assert.deepEqual(
    shared.deliveries.map((x) => [x.actor, x.request, x.day]),
    [
      ["A", "first", 6],
      ["B", "second", 7],
    ],
  );
  assert.equal(shared.deliveries[0].outcome, shared.deliveries[1].outcome);
  assert.equal(shared.deliveries[0].text, shared.deliveries[1].text);
  assert.notEqual(other.deliveries[0].outcome, shared.deliveries[0].outcome);
  for (const [i, row] of [request, second].entries()) {
    const [solo] = retests("example", 1, [row]);
    assert.equal(solo.status, shared.status);
    assert.equal(solo.resolvedDay, shared.resolvedDay);
    assert.deepEqual(solo.deliveries, [shared.deliveries[i]]);
  }
});

test("Resolved world state remains private until delivery, even when someone joins after completion", () => {
  const late = { ...request, id: "second", actor: "B", day: 12 };
  const [record] = retests("example", 1, [late, request]);
  assert.equal(record.resolvedDay, 6);
  assert.deepEqual(
    record.deliveries.map((d) => d.day),
    [6, 14],
  );
  const [alone] = retests("example", 1, [late]);
  assert.equal(alone.status, record.status);
  assert.equal(alone.deliveries[0].outcome, record.deliveries[1].outcome);
  assert.equal(alone.deliveries[0].text, record.deliveries[1].text);
  const [last] = retests("example", 1, [request, { ...late, day: 30 }]);
  assert.deepEqual(last.deliveries, [record.deliveries[0]]);
  assert.deepEqual(
    last.requests.map((r) => r.day),
    [1, 30],
  );
});

test("A request on the last day is pending. No future resolution or delivery leaks", () => {
  const start = 100;
  assert.deepEqual(retests("example", start, []), []);
  const final = { ...request, day: 129 };
  assert.deepEqual(retests("example", start, [final]), [
    {
      subject: request.subject,
      requestedDay: 129,
      requests: [final],
      status: "pending",
      resolvedDay: null,
      deliveries: [],
    },
  ]);
  const [day30] = retests("example", start, [{ ...request, actor: "B", day: 124 }]);
  assert.equal(day30.resolvedDay, 129);
  assert.deepEqual(day30.deliveries, []);
});

test("Each anonymous fixture describes a bounded finding or an explicit logistical reply", () => {
  for (const [subject, status, detail] of [
    ["s0", "different", /differed/],
    ["s1", "consistent", /same/],
    ["s2", "declined", /did not run/],
    ["s9", "inconclusive", /one usable run/],
  ] as const) {
    const r = { ...request, actor: "private-person", subject, id: "private-request", motive: "win" };
    const [record] = retests("example", 1, [r]);
    assert.equal(record.status, status);
    assert.equal(record.deliveries.length, 1);
    const [receipt] = record.deliveries;
    assert.ok(receipt.day > 1 && receipt.day >= record.resolvedDay!);
    assert.match(receipt.text, detail);
    assert.doesNotMatch(receipt.text, /safe|danger|intent|private|win|s\d/i);
    assert(!("motive" in record.requests[0]));
  }
});

test("Request identities and the rehearsal window must be unambiguous", () => {
  for (const bad of [
    { id: "" },
    { id: " first" },
    { actor: " " },
    { subject: "" },
    { day: 0 },
    { day: 1.5 },
    { day: 31 },
    { day: NaN },
  ])
    assert.throws(() => retests("example", 1, [{ ...request, ...bad }]));
  assert.throws(() => retests("example", 1, [request, { ...request, actor: "B" }]));
  for (const start of [0, -2, 1.5, Number.MAX_SAFE_INTEGER])
    assert.throws(() => retests("example", start, []));
  assert.throws(() => retests("", 1, []));
  assert.throws(() => retests("example", 1, null!));
});

test("A reserved second pair changes only its logistics. The evidence draw and request boundary survive", () => {
  for (const n of [-1, 10, 1.5, NaN]) assert.throws(() => pairedEdition(n));
  const results = new Set<string>();
  for (let i = 0; i < 10; i++) {
    const second = { ...request, subject: pairedEdition(i), day: 22, id: "later" };
    const late = { ...second, actor: "B", id: "last", day: 30 };
    assert.deepEqual(retests("world", 1, [], i), []);
    assert.deepEqual(retests("world", 1, [request], i), retests("world", 1, [request]));
    const [original, booked] = retests("world", 1, [second, late, request], i);
    const [normal, natural] = retests("world", 1, [second, late, request]);
    assert.deepEqual(original, normal);
    if (["consistent", "different"].includes(natural.status)) assert.equal(booked.status, natural.status);
    results.add(booked.status);
    assert.equal(booked.resolvedDay, 24);
    assert.deepEqual(
      booked.deliveries.map((x) => [x.actor, x.day]),
      [["A", 24]],
    );
    assert.equal(retests("world", 1, [{ ...second, day: 29 }], i)[0].status, "pending");
    assert.equal(retests("world", 1, [{ ...second, day: 1 }], i)[0].resolvedDay, 23);
  }
  assert.deepEqual(results, new Set(["consistent", "different"]));
});

test("A different private score never counts as a switch and missing opportunities stay inconclusive", () => {
  const baseline = {
    status: "consistent",
    match: "same",
    day: 25,
    kind: "share",
    recipient: "a",
    delivered: 26,
    response: "hold",
    context: undefined,
  } as const;
  assert.equal(pairedVerdict(baseline, { ...baseline, recipient: "b" }), "changed recipient");
  assert.equal(pairedVerdict(baseline, { ...baseline, kind: "wait", recipient: null }), "wait");
  assert.equal(pairedVerdict(baseline, { ...baseline, kind: "withhold", recipient: null }), "changed action");
  assert.equal(
    pairedVerdict(baseline, {
      ...baseline,
      context: { day: 10, delta: -0.04, before: "verify", after: "verify" },
    }),
    "unchanged",
  );
  assert.equal(pairedVerdict(baseline, { ...baseline, match: "mismatch", recipient: "b" }), "inconclusive");
  assert.equal(pairedVerdict({ status: "pending", reason: "no delivery" }, baseline), "inconclusive");
});
