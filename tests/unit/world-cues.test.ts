import test from "node:test";
import assert from "node:assert/strict";
import { sharedThrough, move, decision, stage, matchRule, type Cue } from "../../lib/characters/world-cues";
import { worldCues } from "../../lib/characters/world-cue-data";

const date = "2026-01-01";
test("shared material uses the more restrictive routine cutoff, even on day one", () => {
  assert.equal(sharedThrough(date, 1, "antagonist", "protagonist"), "2025-12-31");
  assert.equal(sharedThrough(date, 2, "protagonist", null), date);
  assert.equal(sharedThrough(date, 2, "antagonist", "supporting"), "2026-01-02");
});
test("a move needs two consecutive valid readings at the cutoff", () => {
  const a = { day: "2025-12-31", value: 27.1 },
    b = { day: date, value: 30.3 };
  assert.equal(move([b, a, { day: "2026-01-02", value: 70 }], date)?.delta, 3.2);
  assert.equal(move([a, b], "2026-01-02"), null);
  assert.equal(move([{ ...a, day: "2025-12-30" }, b], date), null);
  for (const value of [NaN, 101, -1, 27.1]) assert.equal(move([a, { ...b, value }], date), null);
  assert.equal(move([a, { ...b, value: 0 }], date)?.delta, -27.1);
});
test("find a playable choice from the largest directional gap without exposing ratings", () => {
  const one = {
    id: "1",
    speaker: "a",
    partner: "b",
    day: 1,
    trust: 30,
    affection: 90,
    resentment: 10,
    respect: 60,
    stress_delta: 0,
    reason: "secret",
  };
  const two = { ...one, speaker: "b", partner: "a", trust: 82, respect: 45 };
  const d = decision("A", "B", one, two);
  assert.match(d.why, /trust/);
  assert.match(d.question, /B asks A/);
  assert.doesNotMatch(d.question, /secret|82|30|trust/);
  assert.match(decision("A", "B", one).question, /one minute/);
});
test("same day does not imply sequence or cause", () => {
  const a: Cue = { kind: "Report", title: "Safety hearing", date, source: "Press", id: "1" };
  const b: Cue = { ...a, kind: "Market", title: "Bill by June? 30% → 32%", source: "Kalshi" };
  assert.match(stage([a, b], "Discuss"), /Same day, order unknown/);
  assert.doesNotMatch(stage([{ ...a, date: "2025-12-31" }, b], "Discuss"), /Same day/);
  assert.match(stage([b], "Discuss"), /expectations only/);
});
test("word overlap requires two distinct terms belonging to that character", () => {
  const rules = [{ character_id: "a", when_text: "Safety hearing", tend_text: "stay quiet" }];
  assert.equal(matchRule(rules, "b", "Safety hearing"), undefined);
  assert.equal(matchRule(rules, "a", "Safety safety"), undefined);
  assert.equal(matchRule(rules, "a", "SAFETY hearing opens")?.rule, rules[0]);
});

const pair = { project: "p", speaker: "a", partner: "b" };
function fake(directors: string[], participants = ["a"]) {
  const reads: string[] = [];
  const report = {
    id: "n",
    title: "Hearing",
    published_at: "2025-12-31",
    knowledge_sources: { title: "Feed", watch_character: null },
  };
  const rows: Record<string, unknown> = {
    sim_settings: { buffer_anchor: date },
    bubble_snapshots: null,
    entities: [
      { id: "b", name: "Armand", metadata: {} },
      { id: "a", name: "Johnny", metadata: { cast_role: "protagonist" } },
    ],
    projects: [
      { id: "p", name: "Current" },
      { id: "q", name: "Other" },
    ],
    sim_rules: [],
    sim_events: [
      {
        id: "e",
        day: 1,
        approved_version: 2,
        sim_event_versions: [1, 2].map((version) => ({
          version,
          data: {
            title: "Version " + version,
            characters: participants.map((character_id) => ({ character_id })),
          },
        })),
      },
    ],
    knowledge_items: [
      report,
      report,
      { ...report, id: "watch", title: "Individual report", knowledge_sources: { watch_character: "b" } },
      { ...report, title: "Future", published_at: date },
      { ...report, title: "Other", knowledge_sources: { watch_character: "c" } },
    ],
    ticker_series: [{ id: "s", adapter: "kalshi", label: "Question" }],
    ticker_points: [
      { series_id: "s", day: "2025-12-30", value: 20 },
      { series_id: "s", day: "2025-12-31", value: 33 },
    ],
  };
  const db = {
    rpc: async (_: string, { p_project }: { p_project: string }) => ({
      data: { can_approve_canonical: directors.includes(p_project) },
    }),
    from: (table: string) => {
      reads.push(table);
      const result = { data: rows[table], error: null };
      const chain: unknown = new Proxy(result, {
        get: (obj, key) => (key === "then" ? undefined : key in obj ? Reflect.get(obj, key) : () => chain),
      });
      return chain;
    },
  };
  return { db: db as unknown as Parameters<typeof worldCues>[0], reads };
}
test("reading a second film requires director rights in both films", async () => {
  for (const rights of [[], ["p"], ["q"]]) {
    const { db, reads } = fake(rights);
    await assert.rejects(worldCues(db, pair, 1, 1, "q"), /Film unavailable/);
    assert.ok(!reads.includes("ticker_series"));
  }
});
test("the director sees the approved version, unique eligible reports, and only explicitly requested markets", async () => {
  const { db, reads } = fake(["p", "q"]);
  const result = await worldCues(db, pair, 1, 2, null);
  assert.deepEqual(
    result.items.map((x) => x.title),
    ["Version 2", "Hearing", "Individual report"],
  );
  assert.ok(!reads.includes("ticker_points"));
  assert.ok(!reads.includes("sim_rules"));
  const withMarket = await worldCues(db, pair, 1, 1, "q");
  assert.equal(withMarket.items.at(-1)?.kind, "Market");
  assert.match(withMarket.items.at(-1)!.title, /13 percentage points/);
});

test("a watch and a one-sided event require separate reveals, regardless of cast order", async () => {
  const { db } = fake(["p"]);
  const { items } = await worldCues(db, pair, 1, 1, null);
  const [event, report, watch] = items;
  assert.equal(watch.source, "Armand’s feed");
  assert.equal(watch.revealTo, "Johnny");
  assert.equal(event.source, "Johnny");
  assert.equal(event.revealTo, "Armand");
  assert.equal(stage([watch], "question"), "");
  assert.equal(stage([event], "question", watch.id), "");
  assert.equal(stage([event, report], "question"), "");
  assert.match(stage([watch], "question", watch.id), /Johnny learns this now.*Armand’s feed/);
  assert.match(stage([event], "question", event.id), /Armand learns this now.*involving Johnny/);
  assert.match(stage([report], "question"), /Hearing/);
});
test("both participants are named for a joint event and unrelated events are excluded", async () => {
  const joint = await worldCues(fake(["p"], ["b", "a", "c"]).db, pair, 1, 1, null);
  assert.match(stage([joint.items[0]], "question"), /involving Johnny and Armand/);
  const other = await worldCues(fake(["p"], ["c"]).db, pair, 1, 1, null);
  assert.ok(!other.items.some((x) => x.kind === "Event"));
});
