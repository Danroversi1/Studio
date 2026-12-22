import assert from "node:assert/strict";
import test from "node:test";
import { replayWatch, type Attention } from "../../lib/rehearsal/concern-watch";
import { launchCalendar, type Launch } from "../../lib/rehearsal/launch-calendar";
import { rivalTape } from "./rival-fixture";
import { date } from "./standing-fixture";

function opening() {
  const { world, reader, tape, launches } = rivalTape();
  const { attention } = replayWatch(world, reader, tape);
  const lead = attention.find((a) => a.verdict === "lead")!;
  const release = launches.find((l) => l.source === lead.source)!;
  const market = attention.find((a) => a.origin === "market")!;
  return { attention, launches, lead, release, market };
}

test("Only reached, confirmed public access adds a launch. Prices remain separate dated context", () => {
  const { attention, launches } = opening();
  const saved = structuredClone({ attention, launches });
  const calendar = (day: number) => launchCalendar(attention, launches, day);
  assert.deepEqual(
    [6, 7, 10, 11, 12, 15, 16, 20, 21, 23].map((d) => calendar(d).gap),
    [0, 0, 0, 1, 1, 1, 2, 2, 3, 3],
  );
  assert.deepEqual(calendar(23).confirmed, [
    { day: 11, date: date(10), lab: "Fictional Lab A", product: "Model A1", region: "US" },
    { day: 16, date: date(15), lab: "Fictional Lab B", product: "Model B2", region: "CN" },
    { day: 21, date: date(20), lab: "Fictional Lab C", product: "Model C3", region: "EU" },
  ]);
  assert.deepEqual(
    calendar(23).expected.map((p) => p.day),
    [9, 14, 19, 23],
  );
  assert.deepEqual(
    calendar(23).expected.map((p) => p.through),
    [8, 13, 18, 22].map(date),
  );
  assert.deepEqual(calendar(8).expected, []);
  assert.deepEqual(calendar(9).expected, [
    {
      source: "market:m:" + date(8),
      day: 9,
      through: date(8),
      deadline: date(25),
      change: "kalshi · Yes 31% → 35% (+4 percentage points) · linked to YES",
    },
  ]);
  assert.deepEqual(calendar(30), calendar(23));
  assert.deepEqual({ attention, launches }, saved);
  assert.deepEqual(launchCalendar([], launches, 23), { gap: 0, confirmed: [], expected: [] });
});

test("No promotion by announcement, investigation, missing provenance, wrong version, or an unreached date", () => {
  const { lead, release } = opening();
  for (const edit of [
    { development: "different" },
    { source: "a".repeat(64) },
    { lab: "  " },
    { product: " " },
    { stage: "announced" as const },
    { date: date(11) },
    { date: "2026-02-29" },
    { date: "2026-7-1" },
    { date: "2026-07-01T00:00:00Z" },
  ]) {
    assert.equal(launchCalendar([lead], [{ ...release, ...edit }], 30).gap, 0);
  }
  for (const edit of [
    { day: 0 },
    { day: 1.5 },
    { day: 31 },
    { through: "2026-06-31" },
    { through: "2026-7-10" },
    { verdict: "investigate" as const },
    { development: "" },
    { source: "" },
  ]) {
    assert.equal(launchCalendar([{ ...lead, ...edit }], [release], 30).gap, 0);
  }
  assert.equal(launchCalendar([{ ...lead, source: "m" }], [{ ...release, source: "m" }], 30).gap, 0);
  assert.equal(launchCalendar([{ ...lead, origin: "routine" }], [release], 11).gap, 1);
  for (const day of [0, NaN, 3.5, Infinity]) assert.throws(() => launchCalendar([lead], [release], day));
});

test("Syndication cannot increase the gap or move knowledge earlier. Revisions respect their own reach", () => {
  const { lead, release } = opening();
  const second: Attention = {
    ...lead,
    source: "1".repeat(64),
    day: 17,
    through: date(16),
    development: "later-wire",
  };
  const copy: Launch = {
    ...release,
    lab: release.lab.toUpperCase(),
    product: "  Model  A1 ",
    date: date(9),
    source: second.source,
    development: second.development!,
  };
  const observed = launchCalendar([lead], [release], 11);
  const asOf = (v: Launch, day: number) => launchCalendar([second, lead, lead], [v, release, release], day);
  assert.deepEqual(asOf(copy, 17), observed);
  const conflict: Launch = { ...copy, region: "EU" };
  assert.deepEqual(asOf(conflict, 16), observed);
  assert.equal(asOf(conflict, 17).gap, 0);
  assert.deepEqual(asOf(conflict, 16), observed);
  assert.equal(asOf({ ...copy, product: "Model A2" }, 17).gap, 2);
  assert.equal(launchCalendar([lead], [release, { ...release, region: "EU" }], 11).gap, 0);
  assert.equal(launchCalendar([lead], [release, { ...release, product: "other" }], 11).gap, 0);
  assert.equal(launchCalendar([lead], [release, { ...release, region: "EU", date: date(12) }], 11).gap, 1);
});

test("Market history keeps only valid reached changes, without private annotations or inferred outcomes", () => {
  const { market, release } = opening();
  const seen = launchCalendar([market, market], [{ ...release, source: market.source }], 30);
  assert.equal(seen.gap, 0);
  assert.equal(seen.expected.length, 1);
  assert.deepEqual(Object.keys(seen.expected[0]).sort(), ["change", "day", "deadline", "source", "through"]);
  for (const edit of [
    { deadline: "2026-02-29" },
    { deadline: date(7) },
    { source: "market:m:" + date(9) },
    { change: " " },
    { through: date(9) },
    { verdict: "lead" as const },
  ]) {
    assert.deepEqual(launchCalendar([{ ...market, ...edit }], [], 23).expected, []);
  }
  const altered = { ...market, day: 12, change: "other" };
  assert.deepEqual(launchCalendar([altered, market], [], 11), seen);
  assert.deepEqual(launchCalendar([market, altered], [], 12).expected, []);
});
