import test from "node:test";
import assert from "node:assert/strict";
import { historyWindow, influenced, validInfluence } from "../../lib/characters/influences";
import { checkedEvidence } from "../../lib/characters/concern-evidence";
import { parseWindowHistory } from "../../lib/ticker/sources";

const date = "2026-11-20";
const m = {
  id: "x",
  local: true,
  paused: false,
  question: "New audit law?",
  deadline: "2027",
  film: "film",
  ref: "audit",
  adapter: "kalshi" as const,
  url: "https://kalshi.com",
};
const l = {
  id: "i",
  series_id: m.id,
  question: m.question,
  deadline: m.deadline,
  day: 1,
  reason: "Public scrutiny",
  direction: "raise" as const,
};
const prices = [
  { day: "2026-11-19", value: 40, series_id: m.id },
  { day: date, value: 60, series_id: m.id },
];
const run = (direction: "raise" | "lower", points = prices) =>
  influenced([{ ...l, direction }], [m], points, date, 1, []);
test("a concern without a stake can experience opposite responses to the same price change", () => {
  assert.equal(run("raise")[0].suggested, "reinforce");
  assert.equal(run("lower")[0].suggested, "counter");
  const falling = [prices[0], { ...prices[1], value: 10 }];
  assert.equal(run("lower", falling)[0].suggested, "reinforce");
  assert.equal(run("raise", falling)[0].suggested, "counter");
});
test("a gap, unrelated series or unchanged price cannot suggest a change", () => {
  for (const patch of [{ day: "2026-11-21" }, { series_id: "y" }, { value: 40 }, { value: 101 }])
    assert.deepEqual(run("raise", [prices[0], { ...prices[1], ...patch }]), []);
});
test("superseded influence snapshots cannot be approved", () => {
  const old = JSON.stringify(run("raise")[0]);
  assert.equal(checkedEvidence(run("lower"), old, "test"), null);
  assert.equal(
    checkedEvidence(influenced([{ ...l, id: "new" }], [m], prices, date, 1, []), old, "test"),
    null,
  );
});
test("direct stake evidence wins over an indirect interpretation", () => {
  const direct = { ...run("raise")[0], source: "direct" };
  assert.deepEqual(influenced([l], [m], prices, date, 1, [direct]), []);
});
test("future links, changed terms, pauses, expiry and nonlocal subscriptions are excluded", () => {
  for (const patch of [{ local: false }, { paused: true }, { question: "changed" }, { deadline: "2028" }])
    assert.ok(!validInfluence(l, { ...m, ...patch }, date, 1));
  assert.ok(!validInfluence(l, m, date, 0));
  assert.ok(!validInfluence(l, m, "2028-01-01", 1));
});
test("backfill ends after the last accessible completed UTC day", () => {
  assert.deepEqual(historyWindow(date, "2026-12-19"), { start: "2026-11-14", end: "2026-11-21" });
  assert.deepEqual(historyWindow(date, date), { start: "2026-11-13", end: date });
});
test("v2 retains last valid price per UTC day, ignores settlement and blanks, rejects partial responses", () => {
  const start = Date.parse(date) / 1000;
  const data = [
    [-1, 0.8],
    [0, 0.3],
    [3600, 0.45],
    [5000, 1, 0],
    [86400, null],
    [172800, 0.7],
  ].map(([d, price, resolution_seconds = 300]) => ({
    timestamp: start + Number(d),
    price,
    resolution_seconds,
  }));
  assert.deepEqual(parseWindowHistory({ data, pagination: { has_more: false } }, start, start + 172800), [
    { day: date, value: 45 },
  ]);
  assert.throws(() => parseWindowHistory({ data, pagination: { has_more: true } }, start, start + 172800));
});
