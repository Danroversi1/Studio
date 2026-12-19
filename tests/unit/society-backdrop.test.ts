import test from "node:test";
import assert from "node:assert/strict";
import { backdrop, worldCutoff, type Observation } from "../../lib/society/backdrop";
import { readBackdrop } from "../../lib/society/backdrop-data";
import { releases } from "../../lib/society/releases";

const now = new Date("2026-12-19T00:01:00Z");
const point = (period: string, value: number, fetched_at = "2026-12-19T10:00:00Z"): Observation => ({
  series: "us.sce.job_loss",
  period,
  value,
  fetched_at,
});
const history = Array.from({ length: 12 }, (_, i) =>
  point(new Date(Date.UTC(2025, 11 + i, 1)).toISOString().slice(0, 10), i + 1),
);

test("use the open world day in UTC, capped at today, never substitute today for an unknown anchor", () => {
  assert.equal(worldCutoff(1, "2026-11-20", now), "2026-11-20");
  assert.equal(worldCutoff(2, "2024-02-28", now), "2024-02-29");
  assert.equal(worldCutoff(50, "2026-11-20", now), "2026-12-19");
  assert.equal(worldCutoff(1, null, now), null);
  assert.equal(worldCutoff(0, "2026-11-20", now), null);
});

test("a later refresh of an old period cannot change the opening day", () => {
  const frame = backdrop("2026-11-20", ["US", "EU"], history);
  assert.deepEqual(frame, backdrop("2026-11-20", ["US", "EU"], []));
  assert.equal(frame.signals.length, 8);
  for (const signal of frame.signals) {
    assert.equal(signal.level, null);
    assert.equal(signal.sources[0].basis, "Published");
    assert.ok(signal.sources[0].date <= frame.through);
    assert.ok(signal.sources[0].period <= frame.through);
  }
  assert.equal(frame.signals[0].trend, "mixed");
  assert.ok(!JSON.stringify(frame).includes("2026-12-07"));
  assert.ok(!JSON.stringify(frame).includes("2026-11-27"));
});

test("a release takes effect only on publication day, scoped per region and theme", () => {
  for (const r of releases) {
    const previous = new Date(Date.parse(r.published) - 86400000).toISOString().slice(0, 10);
    const before = backdrop(previous, [r.region], []);
    assert.ok(!JSON.stringify(before).includes(r.url));
    const on = backdrop(r.published, [r.region], []);
    assert.ok(on.signals.every((s) => s.region === r.region));
    for (const s of on.signals.filter((s) => r.findings[s.theme])) {
      assert.equal(s.sources[0].url, r.url);
      assert.equal(s.sources[0].date, r.published);
    }
  }
  assert.deepEqual(backdrop("2026-12-19", [], history).signals, []);
});

test("retained survey history uses the index. Future periods and next-day revisions stay out", () => {
  const frame = backdrop("2026-12-19", ["US"], history);
  assert.equal(frame.signals[0].trend, "worse");
  assert.equal(frame.signals[0].level, "Very gloomy · 0.0 / 10");
  assert.equal(frame.signals[0].sources[0].basis, "Recorded");
  assert.deepEqual(
    backdrop(
      "2026-12-19",
      ["US"],
      [
        ...history,
        point("2027-01-01", 99),
        point("2026-12-01", 99, "2026-12-19T19:00:00-05:00"),
        point("2026-12-01", 44, "invalid"),
      ],
    ),
    frame,
  );
  const early = point("2026-12-01", 3, "2026-12-19T18:59:59-05:00");
  assert.equal(backdrop("2026-12-19", ["US"], [...history, early]).signals[0].trend, "better");
});

test("gaps, tied directions and old readings are distinct from a steady month", () => {
  const recent = backdrop("2026-12-19", ["US"], [point("2026-12-01", 3)]).signals[0];
  assert.equal(recent.sources[0].basis, "Recorded");
  assert.equal(recent.trend, null);
  const gap = [
    point("2027-04-01", 5, "2027-06-10T01:00:00Z"),
    point("2027-06-01", 7, "2027-06-10T01:00:00Z"),
  ];
  assert.equal(backdrop("2027-06-12", ["US"], gap).signals[0].trend, null);
  const two = [
    point("2027-05-01", 4, "2027-06-10T01:00:00Z"),
    point("2027-06-01", 7, "2027-06-10T01:00:00Z"),
  ];
  const opposite = two.map((p) => ({ ...p, series: "us.sce.job_find" }));
  assert.equal(backdrop("2027-06-12", ["US"], [...two, ...opposite]).signals[0].trend, "mixed");
  assert.ok(backdrop("2027-06-12", ["US"], history).signals.every((s) => !s.sources.length && !s.trend));
});

function fakeDb({
  anchor,
  first,
  day = 1,
  regions = ["EU"],
  fail = false,
}: {
  anchor?: string;
  first?: string;
  day?: number;
  regions?: string[];
  fail?: boolean;
}) {
  const calls: string[] = [];
  const db = {
    from(table: string) {
      calls.push(table);
      const data: Record<string, unknown> = {
        sim_settings: { clock_day: day - 1, buffer_anchor: anchor },
        bubble_settings: { society_regions: regions },
        bubble_snapshots: first ? { run_date: first } : null,
      };
      const q = {
        select() {
          return q;
        },
        order() {
          return q;
        },
        limit() {
          return q;
        },
        gte() {
          return q;
        },
        lte() {
          return q;
        },
        eq(key: string, value: string) {
          assert.equal(value, "film");
          assert.equal(key, table === "bubble_snapshots" ? "entities.project_id" : "project_id");
          return q;
        },
        in(key: string, ids: string[]) {
          assert.equal(key, "series");
          assert.ok(ids.length && ids.every((id) => id.startsWith("eu.")));
          return q;
        },
        lt(key: string, value: string) {
          assert.equal(key, "fetched_at");
          assert.equal(value, "2025-11-21T00:00:00Z");
          return q;
        },
        maybeSingle() {
          return { data: data[table] };
        },
        range(from: number, to: number) {
          assert.equal(to, from + 999);
          return from === 0
            ? { data: Array(1000).fill(point("2025-10-01", 2)) }
            : fail
              ? { error: "unavailable" }
              : { data: [] };
        },
      };
      return q;
    },
  };
  return { db: db as unknown as Parameters<typeof readBackdrop>[0], calls };
}

test("signed-in loader respects the film settings, earliest snapshot and explicit anchor", async () => {
  for (const settings of [{ first: "2025-11-20" }, { first: "2025-10-12", anchor: "2025-11-20" }]) {
    const { db, calls } = fakeDb(settings);
    const data = await readBackdrop(db, "film", 1);
    assert.equal(data?.through, "2025-11-20");
    assert.deepEqual(data?.regions, ["EU"]);
    assert.equal(calls.filter((t) => t === "society_points").length, 2);
  }
});

test("no unbounded reads after changed day, missing date, disabled regions or a failed page", async () => {
  const missing = fakeDb({});
  assert.equal(await readBackdrop(missing.db, "film", 1), null);
  const off = fakeDb({ first: "2025-11-20", regions: [] });
  assert.deepEqual((await readBackdrop(off.db, "film", 1))?.regions, []);
  const stale = fakeDb({ day: 2 });
  await assert.rejects(readBackdrop(stale.db, "film", 1), /settings unavailable/);
  for (const { calls } of [missing, off, stale]) assert.ok(!calls.includes("society_points"));
  const partial = fakeDb({ first: "2025-11-20", fail: true });
  await assert.rejects(readBackdrop(partial.db, "film", 1), /readings unavailable/);
});
