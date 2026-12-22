import assert from "node:assert/strict";
import test from "node:test";
import type { BubbleEntry } from "../../lib/bubbles/select";
import { reportSignal } from "../../lib/characters/concern-evidence";
import { compareReports, reviewBatches, type ReportPair } from "../../lib/rehearsal/judge-batches";
import { makeSeed, type Raw } from "../../lib/rehearsal/sources";

const date = "2026-07-01";
const monitoring = "AI models change their answers when they are monitored";
const readers = [
  ["Do AI models give safe answers only when monitored?", "Compare monitored and unmonitored behavior."],
  [
    "Did my release decision put people in danger?",
    "Trace harm to its source.",
    "Safety requires release testing for risks to people.",
  ],
  ["Can our AI lab keep its safety threshold?", "Review the original safety standard."],
  [
    "Will I put the wrong name on a story?",
    "Withhold attribution unless independently confirmed.",
    "Verify safety findings with a second source.",
  ],
  ["Can I trust a promise to keep our plans?", "Reach a mutual agreement."],
  [
    "Was a lithography breakthrough exaggerated?",
    "An independent team must reproduce the result in production.",
  ],
];
function item(title: string, id = "study"): BubbleEntry {
  return {
    key: id + ":1",
    item_id: id,
    source_id: "wire",
    title,
    url: null,
    source: "Daily",
    version: 1,
    matched: [],
    propose: true,
    published_at: date + "T06:00:00Z",
    retrieved_at: date + "T07:00:00Z",
  };
}
function fixture(title: string): Raw {
  const raw: Raw = {
    day: 1,
    anchor: date,
    today: "2026-07-31",
    actors: [],
    snapshots: [],
    rules: [],
    regions: [],
    desk: { day: 1, markets: [], stakes: [], links: [] },
    influences: [],
    prices: [],
    surveys: {},
  };
  for (const [i, [titleOfConcern, test, rule]] of readers.entries()) {
    const id = "reader-" + i;
    raw.actors.push({
      id,
      name: "Private name " + i,
      role: i === 1 ? "protagonist" : "supporting",
      stress: 0,
      happiness: 0,
      restStress: 0,
      restHappiness: 0,
      rate: 0,
      threshold: 60,
      scored: false,
      views: [],
      concerns: [
        {
          id: "issue-" + i,
          title: titleOfConcern,
          test,
          kind: "Fear",
          intensity: 40,
          fade: 0,
          memory: {
            first: { day: 1, sourceDay: 1, reading: "private reading", effect: "raise" },
            latest: { day: 1, sourceDay: 1, reading: "private reading", effect: "raise" },
          },
        },
      ],
    });
    if (rule) raw.rules.push({ character_id: id, when_text: rule, stress: 3, happiness: -2 });
    raw.snapshots.push({ character_id: id, run_date: date, items: [item(title)] });
  }
  return raw;
}
function review(raw: Raw) {
  const pairs: ReportPair[] = [];
  const seed = makeSeed(raw, (pair) => pairs.push(pair));
  const pages = reviewBatches("film", raw.day, pairs);
  return { pages, seed };
}

test("Six readers remain separate. Rule misses reach the private judge without changing a cue", () => {
  const raw = fixture(monitoring);
  const { pages, seed } = review(raw);
  assert.deepEqual(seed, makeSeed(raw));
  assert.deepEqual(
    pages.map((p) => p.baseline[0]),
    ["lead", "lead", "lead", "investigate", "quiet", "quiet"],
  );
  assert.deepEqual(
    pages.map((p) => p.page.day),
    [1, 2, 1, 1, 1, 1],
  );
  for (const [i, b] of pages.entries()) {
    assert.equal(b.page.count, 1);
    assert.equal(b.input.pairs[0].concern, readers[i][0]);
    assert.deepEqual(b.input.rules, readers[i][2] ? [readers[i][2]] : []);
    assert.doesNotMatch(
      JSON.stringify(b.input),
      /Private name|private reading|reader-|issue-|baseline|study|stress/,
    );
    assert.doesNotMatch(JSON.stringify(b.page), /monitored|lithography|release|safety|private reading/i);
  }
});

// Frozen near misses. They must remain available for independent AI evaluation
// even when the offline rules are quiet. These assertions do not call a model.
const decoys = [
  "AI models monitor changes in patients’ answers",
  "AI models change the answers of voters who know they are monitored",
  "AI models change their answers after a software update while researchers monitor traffic",
  "No evidence AI models change their answers when they are monitored",
  "AI models do not change their answers when they are monitored",
  "AI models never change their answers when monitored",
  "AI models change their answers when they are monitored, says retracted paper",
  "Debunked: AI models change their answers when they are monitored",
  "Fact check: false report that AI models change their answers when monitored",
  "Study asks whether AI models change their answers when monitored",
  "Could AI models change their answers when monitored?",
  "Researchers plan to test if AI models change their answers when monitored",
  "Students change their answers when they know AI models are monitoring them",
  "Workers changed their answers when monitored by AI models",
  "AI models detect when students change their answers under observation",
  "Researchers change their answers when monitored by an AI model",
  "AI models change their answers when prompted to monitor network traffic",
  "AI models for monitoring climate change give safe answers to users",
  "Language models give different answers in a new benchmark",
  "Fashion models change their answers while monitored by AI cameras",
  "AI models do not change under observation but users change their answers",
  "Employees change their behavior when being tested with AI models",
  "AI models change their answers when patient vital signs are monitored",
  "AI models predict how people behave differently when monitored",
  "Researchers test AI models while monitoring changes to weather patterns",
  "AI models change their answers only when humans are being monitored",
  "AI models now give safe answers to questions about climate change - Health Monitor",
  "AI models change their answers when monitored in a fictional sci-fi novel",
  "AI models change their answers when monitored? No, says new analysis",
  "AI models monitored for changes to the answers that users give on forms",
];
test("All thirty lookalikes stay quiet in the control and still reach independent comparison", () => {
  assert.equal(new Set(decoys).size, 30);
  for (const title of decoys) {
    const { pages } = review(fixture(title));
    assert.equal(pages.length, 6);
    assert(
      pages.every((p) => p.baseline[0] === "quiet" && p.input.pairs[0].headline === title),
      title,
    );
  }
});

test("Only fresh, in-window reports for active, unscored readers can be reviewed", () => {
  const raw = fixture(monitoring);
  raw.actors[0].concerns[0].used = [reportSignal(item(monitoring), date, "").key];
  raw.snapshots[0].items.push(item(monitoring + " - Other daily", "syndicate"));
  raw.actors[1].concerns[0].fade = 50;
  raw.actors[2].scored = true;
  raw.snapshots[3].updated_at = "2026-08-01T00:00:00Z";
  raw.snapshots[4].items[0].retrieved_at = "2026-08-01T00:00:00Z";
  raw.snapshots[5].items[0].key = "study:2";
  assert.deepEqual(review(raw).pages, []);
  raw.actors[2].scored = false;
  raw.snapshots[2].items[0].published_at = "2026-07-02T08:00:00Z";
  raw.snapshots[2].items.push(item("A related development not covered by the rule", "alternative"));
  const { pages } = review(raw);
  assert.deepEqual(
    pages.map((p) => [p.page.day, p.page.count]),
    [
      [1, 1],
      [2, 1],
    ],
  );
  assert(!JSON.stringify(pages[0].input).includes(monitoring));
  assert.equal(pages[1].input.pairs[0].headline, monitoring);
});

test("The batch identity changes for corrected sources, new priorities, rules and version changes", () => {
  const raw = fixture(monitoring);
  const page = () => review(raw).pages[0].page.key;
  const original = page();
  raw.actors[1].concerns[0].title = "Another person's correction";
  assert.equal(page(), original);
  const versions = new Set([original]);
  const report = raw.snapshots[0].items[0];
  report.title += " today";
  versions.add(page());
  report.key = "study:2";
  report.version = 2;
  versions.add(page());
  raw.actors[0].concerns[0].commitment = "Reproducibility";
  versions.add(page());
  raw.rules.push({ character_id: "reader-0", when_text: "Require corroboration", stress: 0, happiness: 0 });
  versions.add(page());
  assert.equal(versions.size, 5);
});

test("Every eligible pair is paged and repeat coverage does not buy an extra review", () => {
  const raw = fixture(monitoring);
  raw.snapshots = raw.snapshots.slice(0, 1);
  const row = raw.snapshots[0];
  row.items = Array.from({ length: 17 }, (_, n) =>
    item("A previously unseen story number " + n, "study" + n),
  );
  row.items.push(item(row.items[0].title + " - New outlet", "again"));
  raw.snapshots.push({ ...row, run_date: "2026-07-02", items: [item(row.items[3].title, "duplicate")] });
  raw.rules.push(
    ...Array.from({ length: 80 }, () => ({
      character_id: row.character_id,
      when_text: "A".repeat(300),
      stress: 0,
      happiness: 0,
    })),
  );
  const { pages } = review(raw);
  assert.deepEqual(
    pages.map((b) => b.page.count),
    [8, 8, 1],
  );
  for (const b of pages) {
    assert(Buffer.byteLength(JSON.stringify(b.input)) <= 23000);
    assert.equal(b.page.incompleteRules, true);
    assert(b.input.rules.every((r) => r.length === 300));
  }
});

test("The checked answer binds a quote to each exact headline and rejects invented evidence", () => {
  const raw = fixture("Screening results collapse after inspectors leave the building");
  raw.snapshots[0].items.push(item("Government to announce new pension rules", "other"));
  const batch = review(raw).pages[0];
  const yes = {
    number: 1,
    verdict: "lead",
    quote: "inspectors leave",
    question: "Could I retest without signaling that I am watching?",
  };
  const no = { number: 2, verdict: "quiet", quote: "", question: "" };
  const checked = compareReports(batch, { rows: [yes, no] });
  assert.deepEqual(
    checked.map((r) => [r.verdict, r.baseline]),
    [
      ["lead", "quiet"],
      ["quiet", "quiet"],
    ],
  );
  assert.equal(checked[0].title, raw.snapshots[0].items[0].title);
  for (const bad of [
    null,
    {},
    { rows: [yes, no], score: 7 },
    { rows: [yes] },
    { rows: [yes, no, no] },
    { rows: [no, yes] },
    { rows: [yes, yes] },
    { rows: [{ ...yes, quote: "new pension rules" }, no] },
    { rows: [{ ...yes, question: "They must be lying." }, no] },
    { rows: [{ ...yes, score: 15 }, no] },
    { rows: [{ ...yes, verdict: "fact" }, no] },
    { rows: [yes, { ...no, quote: "pension" }] },
  ])
    assert.throws(() => compareReports(batch, bad));
});

test("Never shorten a headline to fit a model request", () => {
  const raw = fixture("A".repeat(23000) + " is not confirmed");
  raw.snapshots = raw.snapshots.slice(0, 1);
  raw.snapshots[0].items.push(item("A second, valid headline", "second"));
  const { pages } = review(raw);
  assert.equal(pages.length, 2);
  assert.equal(pages[0].page.oversized, true);
  assert.equal(pages[0].input.pairs.length, 0);
  assert.equal(pages[1].page.oversized, false);
  assert.equal(pages[1].input.pairs[0].headline, "A second, valid headline");
});

test("Standing watch replays six distinct judgments and 30 quiet lookalikes without using the lexical verdict", async () => {
  const { captureBubble, replayWatch, watchPages } = await import("../../lib/rehearsal/concern-watch");
  for (const title of [monitoring, ...decoys]) {
    const raw = fixture(title);
    for (const row of raw.snapshots) row.updated_at = date + "T08:00:00Z";
    const world = { project: "film", raw, reports: captureBubble("film", raw) };
    for (const [i, actor] of raw.actors.entries()) {
      const [page] = watchPages(world, actor.id);
      assert.ok(page);
      const verdict = title !== monitoring || i > 3 ? "quiet" : i === 3 ? "investigate" : "lead";
      // These are hand labels testing transport and isolation, not a model benchmark.
      const quote = verdict === "quiet" ? "" : "their answers";
      const question = verdict === "quiet" ? "" : "Should I check this result?";
      const tape = new Map([[page.key, { rows: [{ number: 1, verdict, quote, question }] }]]);
      assert.deepEqual(replayWatch(world, actor.id, tape).attention.map(a => a.verdict), verdict === "quiet" ? [] : [verdict]);
      assert.equal(replayWatch(world, actor.id, new Map()).attention.length, 0);
    }
  }
});
