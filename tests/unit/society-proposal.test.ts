import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { moodWindow, proposalMoods, proposalSociety } from "../../lib/society/proposal-context";

const now = new Date("2026-12-19T20:00:00Z");
const anchor = "2026-11-20";
const tl = { anchor, worldDay: 1 };
const settings = { buffer_anchor: null, clock_day: 0 };
const opening = { anchor, day: 1, through: anchor };
const cast = ["protagonist", "antagonist", "supporting", "featured"].map((cast_role) => ({
  id: cast_role,
  metadata: { cast_role },
}));

// Exercise Supabase query construction against a local fetch stub. No database credentials.
function fixture(first: string | null = anchor, fail = false) {
  const calls: URL[] = [];
  const through: string[] = [];
  const db = createClient("https://example.invalid", "test", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        calls.push(url);
        const query = url.searchParams;
        switch (url.pathname.split("/").pop()) {
          case "sim_settings":
            return Response.json([settings]);
          case "bubble_snapshots":
            return Response.json(first ? [{ run_date: first }] : []);
          case "bubble_settings":
            return Response.json([{ society_regions: ["US"] }]);
          case "society_points_at":
            through.push(JSON.parse(String(init?.body)).p_through);
            if (fail) return Response.json({ code: "42501", message: "Unavailable" }, { status: 403 });
            // This entire batch is too recent for November, even where the survey period itself fits.
            return Response.json(
              Array.from({ length: 12 }, (_, i) => ({
                series: "us.sce.job_loss",
                period: new Date(Date.UTC(2025, 11 + i, 1)).toISOString().slice(0, 10),
                value: i + 1,
                fetched_at: "2026-12-19T10:00:00Z",
              })),
            );
          case "mood_days": {
            const id = query.get("character_id")!.includes("protagonist") ? "protagonist" : "supporting";
            return Response.json([
              { character_id: id, score: 3, override: 0 },
              { character_id: id, score: 8 },
            ]);
          }
          default:
            return Response.json({ message: "Unexpected data source" }, { status: 400 });
        }
      },
    },
  });
  return { db, calls, through };
}

test("no inferred present when a reliable anchor is absent or the open day changed", async () => {
  const { db, calls } = fixture(null);
  assert.equal(await moodWindow(db, "film", settings, 1, tl, now), null);
  assert.equal(await moodWindow(db, "film", settings, 2, tl, now), null);
  assert.equal(await moodWindow(db, "film", { ...settings, clock_day: 1 }, 1, tl, now), null);
  assert.equal(await moodWindow(db, "film", { ...settings, buffer_anchor: "2026-11-19" }, 1, tl, now), null);
  assert.deepEqual(await proposalSociety(db, "film", null), []);
  assert.equal((await proposalMoods(db, "film", null, cast)).size, 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].searchParams.get("entities.project_id"), "eq.film");
});

test("public context on opening day uses only eligible archived trends in the chosen society", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now });
  const { db, calls, through } = fixture();
  const window = await moodWindow(db, "film", settings, 1, tl);
  assert.deepEqual(window, opening);
  const context = await proposalSociety(db, "film", window);
  assert.deepEqual(through, [anchor]);
  assert.ok(context.length > 0 && context.every((c) => c.region === "US" && c.level === null));
  assert.deepEqual(
    context.find((c) => c.theme === "affordability"),
    { region: "US", theme: "affordability", level: null, trend: "worse", through: anchor },
  );
  assert.ok(calls.every((url) => !url.pathname.endsWith("/society_points")));
});

test("available history retains its level, a missing or changed snapshot never falls back to live data", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now });
  const today = "2026-12-19";
  const current = { anchor: today, day: 1, through: today };
  const { db } = fixture(today);
  const jobs = (await proposalSociety(db, "film", current)).find((c) => c.theme === "jobs");
  assert.equal(jobs?.level, "Very gloomy · 0.0 / 10");
  assert.equal(jobs?.trend, "worse");
  assert.deepEqual(await proposalSociety(db, "film", opening), []);
  const missing = fixture(today, true);
  assert.deepEqual(await proposalSociety(missing.db, "film", current), []);
  assert.ok(missing.calls.every((url) => !url.pathname.endsWith("/society_points")));
});

test("personal mood is limited by routine access and excludes later edits, including overrides", async () => {
  const { db, calls } = fixture();
  const mood = await proposalMoods(db, "film", opening, cast);
  assert.equal(mood.get("protagonist"), 0);
  assert.equal(calls.length, 2);
  const [behind, present] = calls.map((c) => c.searchParams);
  assert.equal(behind.get("character_id"), "in.(protagonist)");
  assert.equal(behind.get("day"), "lte.2026-11-19");
  assert.equal(behind.get("updated_at"), "lt.2026-11-20T00:00:00Z");
  assert.equal(present.get("character_id"), "in.(antagonist,supporting)");
  assert.equal(present.get("day"), "lte.2026-11-20");
  assert.equal(present.get("updated_at"), "lt.2026-11-21T00:00:00Z");
  assert.ok(calls.every((u) => u.searchParams.get("project_id") === "eq.film"));
});

test("when story time runs ahead, nobody's personal mood goes beyond today", async () => {
  const { db, calls } = fixture();
  const window = await moodWindow(
    db,
    "film",
    { buffer_anchor: anchor, clock_day: 49 },
    50,
    { anchor, worldDay: 50 },
    now,
  );
  assert.equal(window?.through, "2026-12-19");
  await proposalMoods(db, "film", window, cast);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].searchParams.get("day"), "lte.2026-12-19");
});

test("a sparse chart is not displaced by a full page of more recent scores", async () => {
  const db = createClient("https://example.invalid", "test", {
    global: {
      fetch: async (input) => {
        const url = new URL(String(input));
        return Response.json(
          url.searchParams.get("offset") === "500"
            ? [{ character_id: "supporting", score: 6, override: null }]
            : Array.from({ length: 500 }, () => ({ character_id: "antagonist", score: 4, override: null })),
        );
      },
    },
  });
  const r = await proposalMoods(db, "film", opening, cast.slice(1));
  assert.equal(r.get("supporting"), 6);
  assert.equal(r.get("antagonist"), 4);
});
