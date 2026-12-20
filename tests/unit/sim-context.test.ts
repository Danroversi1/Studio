import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { advanceDay, reassessEvent } from "../../lib/sim/run";
import { contextReads, proposalMoods, proposalSociety } from "../../lib/society/proposal-context";

const anchor = "2026-11-20";
const window = { anchor, through: anchor, day: 1 };
const cast = ["protagonist", "supporting", "featured"].map((cast_role) => ({
  id: cast_role,
  metadata: { cast_role },
}));
const failure = (code = "42501") =>
  Response.json({ code, message: "Private query detail" }, { status: 403 });

test("an omitted mood read, a valid empty result and an interrupted read have distinct labels", async () => {
  let fail = false;
  const db = createClient("https://db.invalid", "test", {
    global: {
      fetch: async (input) => {
        const query = new URL(String(input)).searchParams;
        if (fail && query.get("character_id")?.includes("protagonist")) return failure();
        return Response.json(fail ? [{ character_id: "supporting", score: 7 }] : []);
      },
    },
  });
  const reads = contextReads();
  await proposalMoods(db, "film", null, cast, reads);
  await proposalSociety(db, "film", null, reads);
  assert.deepEqual(reads, { personal_mood: "skipped_no_window", society_mood: "skipped_no_window" });
  await proposalMoods(db, "film", window, [cast[2]], reads);
  assert.equal(reads.personal_mood, "skipped_no_tracked_cast");
  await proposalMoods(db, "film", window, cast, reads);
  assert.equal(reads.personal_mood, "empty");
  fail = true;
  const result = await proposalMoods(db, "film", window, cast, reads);
  assert.equal(result.get("supporting"), 7);
  assert.equal(reads.personal_mood, "partial_failure");
  await proposalMoods(db, "film", window, [cast[0]], reads);
  assert.equal(reads.personal_mood, "unavailable");
  await proposalMoods(db, "film", window, [cast[1]], reads);
  assert.equal(reads.personal_mood, "loaded");
});

test("survey settings, archive fallback and query errors remain distinguishable", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-19T12:00:00Z") });
  let regions: string[] = [];
  let code = "";
  const db = createClient("https://db.invalid", "test", {
    global: {
      fetch: async (input) => {
        switch (new URL(String(input)).pathname.split("/").pop()) {
          case "sim_settings": return Response.json([{ clock_day: 0, buffer_anchor: anchor }]);
          case "bubble_settings": return Response.json([{ society_regions: regions }]);
          case "society_points_at": return code ? failure(code) : Response.json([]);
          default: return Response.json([]);
        }
      },
    },
  });
  const reads = contextReads();
  await proposalSociety(db, "film", { ...window, through: "2026-11-19" }, reads);
  assert.equal(reads.society_mood, "skipped_cutoff_changed");
  await proposalSociety(db, "film", window, reads);
  assert.equal(reads.society_mood, "skipped_no_regions");
  regions = ["US"];
  const first = await proposalSociety(db, "film", window, reads);
  assert.ok(first.length);
  assert.equal(reads.society_mood, "loaded");
  code = "PGRST202";
  assert.deepEqual(await proposalSociety(db, "film", window, reads), first);
  assert.equal(reads.society_mood, "archive_only");
  code = "42501";
  assert.deepEqual(await proposalSociety(db, "film", window, reads), []);
  assert.deepEqual(reads, { personal_mood: "not_requested", society_mood: "unavailable" });
});

// Exercise the two real entry points against local HTTP stubs. No external requests.
function mockEnvironment(t: TestContext) {
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: "https://db.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "test",
    ANTHROPIC_BASE_URL: "https://model.invalid",
    ANTHROPIC_API_KEY: "test",
  };
  for (const [key, value] of Object.entries(env)) {
    const before = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (before === undefined) delete process.env[key];
      else process.env[key] = before;
    });
  }
}

test("Prepare stores only labels in inputs, reassess logs skips without altering the proposal or usage", async (t) => {
  mockEnvironment(t);
  const records: unknown[][] = [];
  t.mock.method(console, "info", (...args: unknown[]) => records.push(args));
  const saved: unknown[] = [], payloads: string[] = [];
  let remaining = 1;
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const path = new URL(req.url).pathname.split("/").pop();
    const body = await req.text();
    const single = req.headers.get("accept")?.includes("vnd.pgrst.object");
    const row = (x: unknown) => Response.json(single ? x : [x]);
    if (path === "sim_run_complete") saved.push(JSON.parse(body).p_inputs.context_reads);
    else if (body) payloads.push(body);
    switch (path) {
      case "sim_settings":
        return row({ clock_day: 0, start_date: anchor, buffer_anchor: anchor, intensity: 1, flexibility: 1 });
      case "sim_run_start_scheduled": return row({ day: 1, remaining, run_id: "r" });
      case "sim_run_complete": return Response.json(0);
      case "entities": return row({ ...cast[0], name: "Private name" });
      case "mood_days":
      case "society_points_at": return failure();
      case "sim_events": return single ? row({ day: 1 }) : Response.json([]);
      case "sim_event_versions":
        return row({ data: { title: "A proposal", description: "An edit", basis: "fiction", sources: [] } });
      case "messages":
        return Response.json({
          stop_reason: "end_turn",
          content: [{ type: "text", text: '{"events":[],"note":"Quiet","characters":[],"rationale":"Quiet"}' }],
          usage: {},
        });
      default: return Response.json([]);
    }
  });
  const prepare = () => advanceDay({ projectId: "film", trigger: "scheduled" });
  assert.ok((await prepare()).ok);
  remaining = 0;
  assert.ok((await prepare()).ok);
  assert.deepEqual(saved, [
    { personal_mood: "unavailable", society_mood: "unavailable" },
    { personal_mood: "unavailable", society_mood: "not_requested" },
  ]);
  assert.ok((await reassessEvent({
    projectId: "film", eventId: "event", version: 1, uid: "user", clearDeps: false, why: "Edit",
  })).ok);
  assert.deepEqual(records.filter(([tag]) => tag === "[simulation_reassess] context_reads"), [
    ["[simulation_reassess] context_reads", { personal_mood: "unavailable", society_mood: "not_requested" }],
  ]);
  for (const body of payloads) assert.doesNotMatch(body, /personal_mood|context_reads|Private query detail/);
});

// Two dated reports may reach only one reader. The others can be told by that reader.
function reassessFixture(t: TestContext, mode: "ok" | "max_tokens" | "invalid" | "outage" | "revised" | "missing") {
  mockEnvironment(t);
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-19T12:00:00Z") });
  const names = ["Ari", "Bea", "Cy"];
  const articles = ["first", "second"].map((id) => ({
    id, version: 1, title: id, url: null, published_at: anchor, retrieved_at: anchor,
    source_id: "wire", content: "", knowledge_sources: { title: "News", archived_at: null },
  }));
  const event = {
    title: "The director’s edit", description: "Two reports arrive", basis: "source", relevance: "News",
    sources: articles.map(({ id, version, title, published_at, retrieved_at, url }) =>
      ({ item_id: id, version, title, published_at, retrieved_at, url, source: "News" })),
  };
  const calls: { max_tokens: number; messages: { content: string }[] }[] = [];
  const charges: { p_ok: boolean; p_usage: unknown; p_cost_usd: number }[] = [];
  const saves: { p_event: string; p_version: number; p_data: typeof event & { characters: { name: string }[] } }[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const path = new URL(req.url).pathname.split("/").pop();
    const single = req.headers.get("accept")?.includes("vnd.pgrst.object");
    const row = (x: unknown) => Response.json(single ? x : [x]);
    switch (path) {
      case "sim_settings": return row({ clock_day: 0, start_date: anchor, buffer_anchor: anchor, intensity: 1, flexibility: 1 });
      case "entities": return Response.json(cast.map((c, i) => ({ ...c, name: names[i] })));
      case "sim_events": return row({ day: 1 });
      case "sim_event_versions": return row({ data: event });
      case "character_knowledge": return row({ character_id: "supporting", collection_id: "news", purpose: "interests", temporal: "story_dated", scope_terms: [] });
      case "knowledge_collection_members": return row({ collection_id: "news", source_id: "wire" });
      case "knowledge_items": return Response.json(mode === "missing" ? articles.slice(1) :
        mode === "revised" ? [articles[0], { ...articles[1], version: 2 }] : articles);
      case "messages": {
        calls.push(await req.json());
        if (mode === "outage") return Response.json({ error: { message: "Private provider detail" } }, { status: 503 });
        const reactions = names.map((name) => ({
          name, involvement: name === "Bea" ? "encounters_source" : "told_by_character",
          told_by: name === "Bea" ? "" : "Bea", stress_step: 1, happiness_step: 0,
          feel: "Concerned", movement: "Checks the reports.", rule_ids: [],
        }));
        return Response.json({
          stop_reason: mode === "max_tokens" ? "max_tokens" : "end_turn",
          content: [{ type: "text", text: mode === "max_tokens" ? '{"characters":[' :
            mode === "invalid" ? "{}" : JSON.stringify({ characters: reactions, rationale: "The reports conflict." }) }],
          usage: { input_tokens: 42245, output_tokens: mode === "max_tokens" ? 2500 : 1350 },
        });
      }
      case "sim_event_reassessed": saves.push(await req.json()); return Response.json(null);
      case "sim_charge": charges.push(await req.json()); return Response.json(null);
      default: return Response.json([]);
    }
  });
  const run = () => reassessEvent({ projectId: "film", eventId: "event", version: 2, uid: "user", clearDeps: false, why: "Edit" });
  return { calls, charges, saves, event, run };
}

test("Reassess can finish above 1200 tokens without changing the edit, citations or access", async (t) => {
  const { run, calls, saves, charges, event } = reassessFixture(t, "ok");
  assert.deepEqual(await run(), { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].max_tokens, 2500);
  const prompt = JSON.parse(calls[0].messages[0].content.slice(6, -7));
  assert.deepEqual(prompt.event.sources.map((s: { who_can_encounter: string[] }) => s.who_can_encounter), [["Bea"], ["Bea"]]);
  assert.equal(saves.length, 1);
  assert.equal(saves[0].p_event, "event");
  assert.equal(saves[0].p_version, 2);
  const { title, description, sources, basis, relevance, characters } = saves[0].p_data;
  assert.deepEqual({ title, description, sources, basis, relevance }, event);
  assert.deepEqual(characters.map((c) => c.name), ["Ari", "Bea", "Cy"]);
  assert.deepEqual(charges.map((c) => [c.p_ok, c.p_cost_usd]), [[true, 0.0049]]);
});

for (const mode of ["max_tokens", "invalid", "outage"] as const) {
  test(`Reassess on ${mode} never retries or saves a proposal and records one failed call`, async (t) => {
    const { run, calls, saves, charges } = reassessFixture(t, mode);
    const result = await run();
    assert.ok(!result.ok);
    assert.doesNotMatch(result.error, /Private provider detail/);
    assert.equal(calls.length, 1);
    assert.equal(saves.length, 0);
    assert.deepEqual(charges.map((c) => c.p_ok), [false]);
    if (mode === "max_tokens") {
      assert.match(result.error, /length limit/);
      assert.deepEqual(charges[0].p_usage, { input_tokens: 42245, output_tokens: 2500 });
      assert.equal(charges[0].p_cost_usd, 0.0055);
    } else assert.doesNotMatch(result.error, /length limit/);
  });
}

for (const mode of ["missing", "revised"] as const) {
  test(`Reassess stops before a paid call if a cited report is ${mode}`, async (t) => {
    const { run, calls, saves, charges } = reassessFixture(t, mode);
    const result = await run();
    assert.ok(!result.ok);
    assert.match(result.error, /source changed or is unavailable/);
    assert.deepEqual([calls.length, saves.length, charges.length], [0, 0, 0]);
  });
}
