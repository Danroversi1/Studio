import test from "node:test";
import assert from "node:assert/strict";
import { candidate, currentLink, library, type Contract, type LinkRow } from "../../lib/ticker/market-stakes";
import { worldCues } from "../../lib/characters/world-cue-data";
import { stage } from "../../lib/characters/world-cues";

const m: Contract = {
  id: "m",
  question: "AGI before 2030?",
  deadline: "2030",
  ref: "agi",
  adapter: "kalshi",
  url: "",
  film: "Emergence",
  local: true,
  paused: false,
};
const link: LinkRow = {
  id: "l",
  series_id: "m",
  stake_id: "s",
  day: 2,
  question: m.question,
  deadline: m.deadline,
  relation: "yes",
};
test("library keeps local subscriptions and distinct providers, ignoring other films' paused entries", () => {
  const other = { ...m, id: "other", local: false };
  const second = { ...other, adapter: "polymarket" as const };
  assert.deepEqual(library([other, m, second, other]), [m, second]);
  assert.deepEqual(library([{ ...other, paused: true }]), []);
  assert.deepEqual(library([{ ...m, paused: true }, other]), [{ ...m, paused: true }]);
});
test("candidate words never equate an announcement or different horizon with an event", () => {
  assert.equal(candidate(m.question, "Will OpenAI announce AGI before 2030?").score, 0);
  assert.equal(candidate(m.question, "AGI before 2029?").score, 0);
  assert.deepEqual(candidate(m.question, "Will AGI happen before 2030?").shared, ["agi"]);
});
test("links exclude future approvals, paused or changed contracts and wrong stakes", () => {
  const s = { day: 1, id: "s" };
  assert.ok(currentLink(link, m, s, 2));
  assert.ok(!currentLink(link, m, s, 1));
  for (const change of [{ paused: true }, { question: "Different" }, { deadline: "2031" }, { id: "other" }])
    assert.ok(!currentLink(link, { ...m, ...change }, s, 3));
  assert.ok(!currentLink(link, m, { ...s, id: "other" }, 3));
});

test("only a local director sees the pair's private links and they never enter stage text", async () => {
  const pair = { project: "film", speaker: "a", partner: "b" };
  let director = true;
  const tables: Record<string, unknown> = {
    projects: [
      { id: "film", name: "Film" },
      { id: "other", name: "Other" },
    ],
    sim_settings: { buffer_anchor: "2026-01-01" },
    bubble_snapshots: null,
    entities: [
      { id: "a", name: "Johnny" },
      { id: "b", name: "Armand" },
    ],
    sim_events: [],
    sim_rules: [],
    knowledge_items: [],
    ticker_series: [{ ...m, label: m.question, meta: { ends: m.deadline } }],
    ticker_points: [
      { series_id: "m", day: "2026-01-01", value: 30 },
      { series_id: "m", day: "2026-01-02", value: 35 },
    ],
    market_stakes: [link],
    character_beats: [
      { id: "s", day: 1, body: "PRIVATE STAKE", character_id: "a", details: { weight: -10 } },
    ],
  };
  const db = {
    rpc: () => ({ data: { can_approve_canonical: director } }),
    from: (table: string) => {
      const chain: unknown = new Proxy(
        {},
        {
          get: (_, prop) =>
            prop === "then"
              ? undefined
              : prop === "data"
                ? tables[table]
                : prop === "error"
                  ? null
                  : () => chain,
        },
      );
      return chain;
    },
  } as unknown as Parameters<typeof worldCues>[0];
  const cues = await worldCues(db, pair, 2, 2, "film");
  assert.equal(cues.marketNotes?.[0].body, "PRIVATE STAKE");
  assert.match(stage(cues.items, ""), /35%/);
  assert.doesNotMatch(stage(cues.items, ""), /PRIVATE/);
  assert.deepEqual((await worldCues(db, pair, 2, 2, "other")).marketNotes, []);
  director = false;
  assert.deepEqual((await worldCues(db, pair, 2, 2, "film")).marketNotes, []);
  await assert.rejects(worldCues(db, pair, 2, 2, "other"), /unavailable/);
});
