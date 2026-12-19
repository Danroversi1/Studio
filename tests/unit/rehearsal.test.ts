import test from "node:test";
import assert from "node:assert/strict";
import { run } from "../../lib/rehearsal/engine";
import { makeSeed, type Raw } from "../../lib/rehearsal/sources";
import type { Actor, Cue, Pressure, Seed } from "../../lib/rehearsal/types";
import { surveyCalendar } from "../../app/projects/[projectId]/world/briefing/rehearsal/surveys";
import type { BubbleEntry } from "../../lib/bubbles/select";

function motive(id: string, kind: Pressure["kind"] = "Fear"): Pressure {
  return {
    id,
    title: "Independent release safety audit",
    test: "The independent safety audit is completed.",
    intensity: 75,
    fade: 0,
    kind,
  };
}
function person(id: string, kind: Pressure["kind"] = "Fear"): Actor {
  return {
    id,
    name: id,
    role: "supporting",
    stress: 0,
    happiness: 10,
    restStress: 0,
    restHappiness: 10,
    rate: 20,
    threshold: 60,
    scored: false,
    views: [],
    concerns: [motive(id, kind)],
  };
}
function setup(...actors: Actor[]): Raw {
  return {
    actors,
    day: 1,
    anchor: "2026-11-20",
    today: "2026-12-19",
    regions: ["US"],
    surveys: {},
    snapshots: [],
    prices: [],
    rules: [],
    desk: { day: 1, markets: [], links: [], stakes: [] },
    influences: [],
  };
}
function news(day = "2026-11-20"): BubbleEntry {
  return {
    title: "Independent release safety audit proposed",
    source: "Daily",
    item_id: "item",
    key: "item:1",
    version: 1,
    source_id: "daily",
    url: null,
    published_at: day + "T12:00:00Z",
    retrieved_at: day + "T13:00:00Z",
    matched: [],
    propose: true,
  };
}
function signal(id: string, day: number, effect: Cue["effect"]): Cue {
  return {
    id: "m:" + day,
    subject: "m",
    title: "External review",
    date: "2026-11-20",
    reason: "Price move",
    type: "Market",
    recorded: "2026-11-20",
    concern: id,
    effect,
    stress: 0,
    happiness: 0,
  };
}
function insert(seed: Seed, c: Cue, day: number) {
  seed.exposures.find((e) => e.actor === c.concern && e.day === day)!.cues.push(c);
}

test("30 days are inclusive, deterministic, and leave the approved snapshot unchanged", () => {
  const p = person("A");
  p.stress = 55;
  p.happiness = -45;
  p.concerns.push({ ...motive("b"), intensity: 100 }, { ...motive("c"), intensity: 100 });
  const seed = makeSeed(setup(p));
  const before = structuredClone(seed);
  const r = run(seed);
  assert.equal(r.steps.length, 30);
  assert.equal(r.steps[0].stress, 55);
  assert.equal(r.steps[1].burden, 12);
  assert.equal(r.steps[1].stress, 46);
  assert.equal(r.steps[1].happiness, -34);
  assert.equal(r.steps.at(-1)?.day, 30);
  assert.deepEqual(r, run(seed));
  assert.deepEqual(seed, before);
});
test("opening score, zero rate, expired fear and exactly one competing reaction", () => {
  const a = person("A");
  a.scored = true;
  a.rate = 0;
  a.concerns[0].fade = 35;
  const b = person("B");
  b.stress = 55;
  const seed = makeSeed(setup(a, b));
  insert(seed, { ...signal("A", 1, "raise"), stress: 7 }, 1);
  insert(seed, { ...signal("B", 1, "raise"), stress: 8 }, 1);
  insert(seed, { ...signal("B", 1, "raise"), stress: 5 }, 1);
  const { steps } = run(seed);
  assert.equal(steps[0].stress, 0);
  assert.equal(steps[0].cue, undefined);
  assert.equal(steps[1].stress, 63);
  assert.equal(steps[1].crossing, true);
  assert.equal(steps[2].stress, 0);
  assert.equal(steps[6].goal, undefined);
});
test("a changed signal preserves the original impression and does not replay the same reversal every day", () => {
  const seed = makeSeed(setup(person("A")));
  for (const d of [1, 2, 3]) insert(seed, signal("A", d, d === 1 ? "raise" : "lower"), d);
  const r = run(seed);
  assert.equal(r.steps[1].recalled?.day, 1);
  assert.match(r.steps[1].recalled!.first, /urgent/);
  assert.match(r.steps[1].recalled!.now, /wait/);
  assert.equal(r.steps[2].recalled, undefined);
  assert.equal(r.steps[0].goal?.tactic, "consult");
});
test("only a matching source can create an unrelated encounter and another person's secret never predicts a choice", () => {
  const a = person("A"),
    b = person("B", "Aspiration");
  a.views = [];
  b.concerns[0].commitment = "Do not reveal";
  const seed = makeSeed(setup(a, b));
  insert(seed, signal("A", 1, "raise"), 1);
  assert.equal(run(seed).scenes.length, 0);
  const wrong = { ...signal("B", 1, "lower"), id: "other" };
  insert(seed, wrong, 1);
  assert.equal(run(seed).scenes.length, 0);
  wrong.id = "m:1";
  for (const d of [2, 3, 4]) {
    insert(seed, signal("A", d, d === 4 ? "lower" : "raise"), d);
    insert(seed, signal("B", d, d === 4 ? "raise" : "lower"), d);
  }
  const r = run(seed);
  const first = r.scenes[0].readings[0];
  assert.equal(first.expected, "consult");
  assert.equal(first.observed, "pause");
  assert(!JSON.stringify(r.scenes).includes("Do not reveal"));
  assert(!JSON.stringify(r.steps.filter((s) => s.actor === "A")).includes("Do not reveal"));
  assert.equal(r.scenes.length, 2);
  assert(r.scenes[1].repeat);
  assert.equal(r.scenes[1].readings[0].expected, "pause");
  assert.match(r.scenes[1].readings[0].basis, /Day 1/);
});
test("a named conflict can redirect an intention after an observed surprise without inventing personal knowledge", () => {
  const a = person("Anna", "Aspiration"),
    b = person("Ben");
  a.concerns[0].title = "Persuade Ben to attend";
  a.views = [{ partner: "Ben", trust: 25 }];
  const r = run(makeSeed(setup(a, b)));
  assert.equal(r.scenes[0].readings[0].expected, "pause");
  assert.equal(r.scenes[0].readings[1].expected, "verify");
  assert.equal(r.steps[2].goal?.tactic, "consult");
  assert.equal(r.steps[2].changed, true);
  const other = person("third");
  other.name = "Ben";
  assert.equal(run(makeSeed(setup({ ...a, views: [] }, b, other))).scenes.length, 0);
});
test("news must be personal, dated, eligible and unique. Ambiguous two-word matches do not change attention", () => {
  const a = person("A");
  a.role = "protagonist";
  const raw = setup(a, person("B"));
  raw.snapshots.push(
    {
      character_id: "A",
      run_date: "2026-11-20",
      items: [news(), { ...news(), item_id: "other", title: "Safety audit unrelated topic" }],
    },
    { character_id: "A", run_date: "2026-11-21", items: [{ ...news(), item_id: "syndicated" }] },
  );
  const r = run(makeSeed(raw));
  assert.equal(r.steps[0].cue, undefined);
  assert.equal(r.steps[2].cue?.title, news().title);
  assert.equal(r.steps.filter((x) => x.cue).length, 1);
  const snapshot = raw.snapshots[0];
  raw.snapshots = [snapshot];
  snapshot.items = [{ ...news(), retrieved_at: "2026-11-23T03:00:00Z" }];
  assert.equal(run(makeSeed(raw)).steps.find((x) => x.cue)?.day, 5);
  snapshot.items = [{ ...news(), published_at: "2026-11-24T03:00:00Z" }];
  assert.equal(run(makeSeed(raw)).steps.find((x) => x.cue)?.day, 6);
  a.concerns[0].used = ["news:item:hash"];
  assert.equal(run(makeSeed(raw)).steps.filter((x) => x.cue).length, 0);
});
test("missing anchors and out-of-range dates cannot fabricate coverage or an outside signal", () => {
  const raw = setup(person("A"));
  raw.snapshots = [{ character_id: "A", run_date: "2026-11-20", items: [news()] }];
  raw.today = "2026-11-19";
  assert(makeSeed(raw).exposures.every((e) => !e.coverage && !e.cues.length && !e.through));
  raw.anchor = null;
  assert(makeSeed(raw).exposures.every((e) => !e.through));
  raw.day = 2;
  assert.throws(() => makeSeed(raw), /Stale/);
});
test("contract terms and two exact closes are essential. A direct link supersedes an indirect link", () => {
  const a = person("A");
  a.concerns[0].stake = "stake";
  const r = setup(a),
    key = { series_id: "m", question: "AI safety review?", deadline: "2026-11-20" };
  r.desk.markets = [
    { ...key, id: "m", adapter: "kalshi", ref: "r", url: "", film: "a", local: true, paused: false },
  ];
  r.desk.links = [{ ...key, day: 1, id: "link", relation: "yes", stake_id: "stake", ended_day: null }];
  r.desk.stakes = [{ id: "stake", character_id: "A", day: 1, body: "review", weight: -100, name: "A" }];
  r.influences = [{ ...key, id: "i", root_id: "A", direction: "lower", reason: "context", day: 1 }];
  r.prices = ["2026-11-19", "2026-11-20", "2026-11-21"].map((day, i) => ({
    series_id: "m",
    day,
    value: 10 + 20 * i,
    fetched_at: day + "T09:37:00Z",
  }));
  const signals = () => makeSeed(r).exposures.flatMap((x) => x.cues);
  assert.equal(signals().length, 1);
  assert.equal(signals()[0].stress, 4);
  r.desk.links[0].relation = "context";
  assert.equal(signals()[0].effect, "lower");
  assert.equal(signals()[0].stress, 0);
  r.desk.markets[0].question = "Different?";
  assert.equal(signals().length, 0);
  r.desk.markets[0].question = key.question;
  r.prices.shift();
  assert.equal(signals().length, 0);
});
test("survey experiment changes only one person's resting target, is capped, and reverts cleanly", () => {
  const a = person("A"),
    b = person("B");
  a.rate = b.rate = 50;
  a.concerns = [];
  b.concerns = [];
  const raw = setup(a, b);
  raw.surveys["2026-11-21"] = [
    { source: "Test", theme: "jobs", region: "US", date: "2026-11-21", trend: "worse" },
  ];
  raw.surveys["2026-11-22"] = [{ ...raw.surveys["2026-11-21"][0], date: "2026-12-03" }];
  const seed = makeSeed(raw),
    trial = { actor: "A", region: "US", theme: "jobs", strength: 3 } as const;
  const baseline = run(seed),
    r = run(seed, trial);
  assert.equal(r.steps[2].stress, 2);
  assert.equal(r.steps[2].happiness, 8);
  assert.equal(r.steps[4].shift, 0);
  assert.deepEqual(r.steps[3], baseline.steps[3]);
  assert.deepEqual(run(seed), baseline);
  assert.deepEqual(run(seed, { ...trial, region: "EU" }), baseline);
});
test("revisions change a trend only when available, even if their survey month is older", () => {
  const revisions = [2, 3, 1].map((value, i) => ({
    value,
    series: "us.sce.job_loss",
    source_id: "nyfed_sce",
    period: i === 0 ? "2025-11-01" : "2025-12-01",
    recorded_at: i < 2 ? "2026-01-01T04:00:00Z" : "2026-01-02T00:00:00Z",
  }));
  const r = surveyCalendar("2026-01-01", "2026-01-02", ["US"], revisions);
  assert.equal(r["2026-01-01"].find((s) => s.theme === "jobs")?.trend, "worse");
  assert.equal(r["2026-01-02"].find((s) => s.theme === "jobs")?.trend, "better");
});

test("a common report can bring the protagonist into a scene only on the later day, never from an earlier version", () => {
  const a = person("A"),
    b = person("B", "Aspiration");
  const raw = setup(a, b);
  const seed = makeSeed(raw);
  insert(seed, { ...signal("A", 1, "raise"), id: "story:1", type: "Report", effect: "uncertain" }, 1);
  const later: Cue = { ...signal("B", 2, "raise"), id: "story:2", type: "Report", effect: "uncertain" };
  insert(seed, later, 2);
  assert.equal(run(seed).scenes.length, 0);
  later.id = "story:1";
  // Both actors would verify a lead. Give the second a distinct, more urgent aim.
  seed.actors[1].concerns.push({ ...motive("other", "Aspiration"), intensity: 100 });
  assert.deepEqual(
    run(seed).scenes.map((s) => s.day),
    [2],
  );
});

test("little market noise cannot force a large change in attention", () => {
  const a = person("A");
  const seed = makeSeed(setup(a));
  insert(seed, { ...signal("A", 1, "raise"), movement: 0.1 }, 1);
  insert(seed, { ...signal("A", 2, "raise"), movement: 8 }, 2);
  const r = run(seed);
  assert.equal(r.steps[0].goal?.tactic, "verify");
  assert.equal(r.steps[1].goal?.tactic, "consult");
});

test("no chronological lookahead when a later price or new report changes", () => {
  const a = person("A"),
    b = person("B", "Aspiration");
  const seed = makeSeed(setup(a, b));
  const before = run(seed);
  insert(seed, signal("A", 14, "raise"), 14);
  insert(seed, signal("B", 14, "lower"), 14);
  const after = run(seed);
  assert.deepEqual(
    before.steps.filter((x) => x.day < 14),
    after.steps.filter((x) => x.day < 14),
  );
  assert.deepEqual(
    before.scenes.filter((x) => x.day < 14),
    after.scenes.filter((x) => x.day < 14),
  );
  assert(after.scenes.length > 0);
});
test("prices imported later require explicit retrospective replay", () => {
  const seed = makeSeed(setup(person("A")));
  insert(seed, { ...signal("A", 1, "raise"), recorded: "2026-11-22" }, 1);
  assert.equal(run(seed).steps[0].cue, undefined);
  assert.equal(run(seed, undefined, true).steps[0].cue?.recorded, "2026-11-22");
  assert.equal(run(seed).steps[0].cue, undefined);
});
