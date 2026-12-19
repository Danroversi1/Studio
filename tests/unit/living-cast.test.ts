import test from "node:test";
import assert from "node:assert/strict";
import {
  sceneChoice,
  livingCast,
  availableReports,
  encounters,
  type HistoryRow,
} from "../../lib/characters/living-cast";
const people = [
  { id: "m", name: "Marie", metadata: { cast_role: "supporting" } },
  { id: "j", name: "Johnny", metadata: { cast_role: "protagonist" } },
  { id: "k", name: "Kid", metadata: { cast_role: "featured" } },
];
const fear: HistoryRow = {
  character_id: "j",
  id: "danger",
  root_id: "danger",
  day: 1,
  seq: 1,
  action: "open",
  note: "Review the release",
  intensity: 80,
  kind: "Fear",
  title: "Did I cause harm?",
  settle_when: "Independent review",
  fade: 5,
  stake_id: null,
  use_in_room: false,
  withdrawn_at: null,
};
const promise: HistoryRow = {
  ...fear,
  id: "promise",
  root_id: "promise",
  seq: 2,
  kind: "Aspiration",
  title: "Make time for Marie",
  intensity: 65,
};
const trust: HistoryRow = {
  ...promise,
  id: "trust",
  root_id: "trust",
  seq: 3,
  character_id: "m",
  title: "Can Johnny keep his word?",
};
const cast = (history: HistoryRow[], day = 1) => livingCast(people, history, [], [], day, "2026-11-20");
test("the cast includes the protagonist on a quiet day and featured roles without history", () => {
  const all = cast([fear, promise, trust]);
  assert.deepEqual(
    all.map((p) => p.name),
    ["Johnny", "Marie", "Kid"],
  );
  assert.deepEqual(
    all[0].open.map((c) => c.intensity),
    [80, 65],
  );
  assert.equal(all[0].through, "2026-11-19");
  assert.equal(all[1].through, "2026-11-20");
  assert.equal(all[0].mood?.baseline, true);
  assert.equal(all[2].mood, null);
  assert.deepEqual(all[2].open, []);
});
test("approved changes respect story day, character, and mood bounds without feeding concern intensity", () => {
  const change = { day: 1, character_id: "j", d_stress: 20, d_happiness: -15 };
  const [j, m] = livingCast(
    people,
    [fear],
    [{ character_id: "j", start_stress: 92, start_happiness: -90 }],
    [change, { ...change, day: 2, d_stress: -100, d_happiness: 100 }],
    1,
  );
  assert.deepEqual(j.mood, { stress: 100, happiness: -100, baseline: false });
  assert.equal(j.open[0].intensity, 80);
  assert.equal(m.mood?.stress, 0);
  assert.equal(j.through, null);
});
test("intensity changes use yesterday's faded level and exclude withdrawn, future and resolved rows", () => {
  const change: HistoryRow = { ...fear, id: "r", day: 3, seq: 4, action: "reinforce", intensity: 85 };
  assert.equal(cast([fear])[0].open[0].delta, null);
  assert.equal(cast([fear, change], 2)[0].open[0].delta, -5);
  assert.equal(cast([fear, change], 3)[0].open[0].delta, 10);
  assert.equal(cast([fear, { ...change, withdrawn_at: "now" }], 3)[0].open[0].intensity, 70);
  assert.equal(cast([fear, { ...change, action: "resolve", intensity: 0 }], 3)[0].open.length, 0);
});
test("a mutual mention chooses the shared promise over Johnny's stronger unrelated fear", () => {
  const pairs = encounters(cast([fear, promise, trust]), [], 1);
  assert.equal(pairs.length, 1);
  assert.deepEqual(pairs[0].namedBy, ["Johnny", "Marie"]);
  assert.equal(pairs[0].first.root.id, "promise");
  assert.equal(pairs[0].second.root.id, "trust");
});
test("ambiguous or partial names never connect unrelated concerns", () => {
  const unrelated = { ...trust, title: "Get a decision" };
  assert.deepEqual(encounters(cast([{ ...promise, title: "Marielle" }, unrelated]), [], 1), []);
  const all = livingCast([...people, { ...people[0], id: "m2" }], [promise, unrelated], [], [], 1);
  assert.deepEqual(encounters(all, [], 1), []);
});
test("a dated relationship stays one-way, latest first, without requiring fresh evidence", () => {
  const all = cast([fear, { ...trust, title: "Get a decision" }]);
  const arc = { speaker: "m", partner: "j", day: 1, seq: 1, reason: "Waiting" };
  const [pair] = encounters(
    all,
    [{ ...arc, day: 2, reason: "Future" }, { ...arc, seq: 2, reason: "Latest" }, arc],
    1,
  );
  assert.equal(pair.ba?.reason, "Latest");
  assert.equal(pair.ab, undefined);
  assert.deepEqual(pair.namedBy, []);
});
test("a dormant concern stays on the roster without creating a scene", () => {
  const all = cast([{ ...promise, intensity: 0 }, trust]);
  assert.equal(all[0].open.length, 1);
  assert.deepEqual(encounters(all, [], 1), []);
});
test("reports respect feed ownership, collection window, publication and retrieval dates and deduplicate IDs", () => {
  const item = {
    item_id: "ok",
    title: "Visible",
    source: "Paper",
    published_at: null,
    retrieved_at: "2026-11-19",
  };
  const row = { character_id: "j", run_date: "2026-11-19", items: [item] };
  const rows = [
    row,
    row,
    { ...row, character_id: "m", items: [{ ...item, item_id: "other" }] },
    { ...row, run_date: "2026-11-12", items: [{ ...item, item_id: "old" }] },
    { ...row, run_date: "2026-11-20", items: [{ ...item, item_id: "tomorrow" }] },
    {
      ...row,
      items: [
        { ...item, item_id: "pub", published_at: "2026-11-20" },
        { ...item, item_id: "ret", published_at: "2026-11-18", retrieved_at: "2026-11-20" },
      ],
    },
  ];
  assert.deepEqual(availableReports(rows, cast([])[0]), [
    { date: "2026-11-19", title: "Visible", source: "Paper" },
  ]);
  assert.deepEqual(availableReports(rows, { id: "j", through: null }), []);
});
test("the cost of a promise comes from a different active concern, independent of cast order", () => {
  const all = cast([fear, promise, trust]);
  for (const order of [all, [...all].reverse()]) {
    const prompt = sceneChoice(encounters(order, [], 1)[0]);
    assert.match(prompt, /Marie ask Johnny/);
    assert.match(prompt, /Did I cause harm/);
  }
  assert.doesNotMatch(sceneChoice(encounters(cast([promise, trust]), [], 1)[0]), /Did I cause harm/);
});
test("mixed motives and shared fears prompt different choices without a market", () => {
  const mixed = sceneChoice(encounters(cast([fear, trust]), [], 1)[0]);
  const both = sceneChoice(encounters(cast([fear, { ...trust, kind: "Fear" }]), [], 1)[0]);
  assert.match(mixed, /Marie ask Johnny to try/);
  assert.match(both, /vouch/);
});
