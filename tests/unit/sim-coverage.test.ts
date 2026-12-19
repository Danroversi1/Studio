import test from "node:test";
import assert from "node:assert/strict";
import { coverageWindow, proposedCoverage, readers, type Snapshot } from "../../lib/sim/coverage";

const now = new Date("2026-12-19T10:00:00Z");
const cast = [
  { id: "lead", reach: 0 },
  { id: "other", reach: 4 },
];
const timeline = { characters: cast, worldDay: 1, anchor: "2026-11-20" };
const window = coverageWindow(timeline, false, now);
const dates = { published_at: "2026-11-17T14:00:00Z", retrieved_at: "2026-11-19T22:00:00Z" };
const item = { ...dates, item_id: "a", version: 1, source_id: "s", propose: true };
const snap: Snapshot = {
  character_id: "lead",
  run_date: "2026-11-19",
  updated_at: "2026-11-19T23:00:00Z",
  items: [item],
};
const report = {
  ...dates,
  id: "a",
  version: 1,
  source_id: "s",
  title: "Settlement",
  content: "",
  knowledge_sources: { watch_query: "settlement", watch_character: null, origin: null },
};
const shares = proposedCoverage(window, [snap], new Set());
const dated = {
  character_id: "lead",
  purpose: "interests",
  temporal: "story_dated",
  scope_terms: [],
  from_beat: null,
} as const;
const lead = { ...dated, scope_terms: [] as string[] };
const other = { ...lead, character_id: "other" };
const discovery = { character_id: "lead", item_id: "a", day: 1 };

test("historical preparation uses the open day and its predecessor, never the wall-clock run date or ahead buffer", () => {
  assert.equal(window.from, "2026-11-19");
  assert.equal(window.reach.get("lead"), "2026-11-19");
  assert.equal(window.reach.get("other"), "2026-11-20");
  assert.equal(coverageWindow(timeline, true, now).from, "2026-10-21");
  assert.equal(coverageWindow({ ...timeline, worldDay: 50 }, false, now).through, "2026-12-19");
  assert.deepEqual(readers(window, report, null, cast, [], shares, []), ["lead"]);
});

test("collection access checks retrieval as well as publication, in UTC, for each reader", () => {
  const linked = [lead, other];
  const today = { ...report, retrieved_at: "2026-11-19T19:00:00-05:00" };
  assert.deepEqual(readers(window, today, window.through, cast, linked, [], []), ["other"]);
  assert.deepEqual(readers(window, today, window.through, cast, linked, [], [discovery]), ["lead", "other"]);
  assert.deepEqual(readers(window, today, window.through, cast, linked, [], [{ ...discovery, day: 2 }]), [
    "other",
  ]);
  for (const change of [
    { published_at: "2026-11-21" },
    { retrieved_at: "2026-11-21" },
    { retrieved_at: "unknown" },
  ]) {
    assert.deepEqual(
      readers(window, { ...report, ...change }, window.through, cast, linked, shares, [discovery]),
      [],
    );
  }
});

test("historical snapshots require an active owner, timely run and update, and eligible entry", () => {
  assert.deepEqual(proposedCoverage(window, [snap], new Set(["lead"])), []);
  for (const change of [
    { character_id: "unlisted" },
    { run_date: "2026-11-18" },
    { run_date: "2026-11-20" },
    { updated_at: "2026-11-20T00:00:00Z" },
    { items: [{ ...item, retrieved_at: "2026-11-20" }] },
    { items: [{ ...item, published_at: "2026-11-21" }] },
    { items: [{ ...item, propose: false }] },
  ])
    assert.deepEqual(proposedCoverage(window, [{ ...snap, ...change }], new Set()), []);
});

test("an available snapshot cannot authorize a different version, source, character or restricted purpose", () => {
  for (const change of [
    { version: 2 },
    { source_id: "x" },
    { knowledge_sources: { ...report.knowledge_sources, watch_character: "other" } },
  ]) {
    assert.deepEqual(readers(window, { ...report, ...change }, window.through, cast, [], shares, []), []);
  }
  const background = { ...lead, temporal: "background" as const };
  assert.deepEqual(readers(window, report, window.through, cast, [background], [], []), []);
  assert.deepEqual(readers(window, report, window.through, cast, [background], shares, []), ["lead"]);
  for (const l of [
    { ...lead, purpose: "director_only" as const },
    { ...lead, from_beat: "scene-4" },
    { ...lead, temporal: "inspiration" as const },
    { ...lead, scope_terms: ["absent"] },
  ])
    assert.deepEqual(readers(window, report, window.through, cast, [l], shares, []), []);
});
