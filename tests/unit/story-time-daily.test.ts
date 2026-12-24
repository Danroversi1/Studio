import assert from "node:assert/strict";
import test from "node:test";
import { rehearseDay, type DailyResult, type Slot } from "../../lib/rehearsal/daily";
import { makeSeed, type Raw } from "../../lib/rehearsal/sources";
import type { Actor, Cue, Exposure, Seed } from "../../lib/rehearsal/types";

const date = (day: number) => "2025-04-" + (day + 23);
const actor: Actor = {
  id: "reader", name: "Reader", role: "supporting", stress: 0, happiness: 0, restStress: 0, restHappiness: 0,
  rate: 20, threshold: 70, scored: false, views: [],
  concerns: [{ id: "test", title: "Will rival AI labs relax the release safety threshold?", kind: "Fear",
    test: "Standards remain intact under competitive pressure.", intensity: 80, fade: 0 }],
};
const report: Cue = {
  id: "report-v1", subject: "news", title: "The original note", date: date(1), concern: "test",
  type: "Report", reason: "Lead", effect: "uncertain", stress: 0, happiness: 0,
};
const exposure = (day: number, cues: Cue[] = [report]): Exposure => ({
  actor: actor.id, day, through: date(day), coverage: true, surveys: [], cues,
});
const seed = (day: number, exposures: Exposure[]): Seed => ({
  actors: [actor], anchor: date(1), day, today: date(day), exposures, regions: [],
});
function next(fresh: Seed, parent: DailyResult | null = null) {
  const slot: Slot = { project: "film", generation: "daily", opening: 1, day: fresh.day, id: "run" + fresh.day,
    run_date: fresh.today, parent_id: parent?.id ?? null, beat_version: 0 };
  return rehearseDay(slot, fresh, {version: 0, beats: []}, parent);
}

test("a postmortem with an old publication date cannot affect an earlier daily choice", () => {
  const control = next(seed(1, [exposure(1, [])]));
  for (const late of [
    { recorded: date(2) }, { recorded: "2025-02-30" }, { date: date(2) },
    { earlier: { day: 1, key: "x", title: "later", date: date(1), reached: 2 } },
    { earlier: { key: "x", title: "same day", date: date(1), reached: 1 } },
    { type: "Market" as const },
  ]) {
    const first = next(seed(1, [exposure(1, [{ ...report, ...late }])]));
    assert.deepEqual(first, control);
    assert.deepEqual(next(seed(2, []), first), next(seed(2, []), control));
  }
  const delivered = next(seed(2, [exposure(2, [{ ...report, recorded: date(2) }])]), control);
  assert.equal(delivered.run.steps[0].cue, undefined);
  assert.equal(delivered.run.steps[1].cue?.recorded, date(2));
});

test("private reader horizon and archive horizon both apply to an old report", () => {
  const fresh = seed(1, [exposure(1)]);
  fresh.actors = [{ ...actor, role: "protagonist" }];
  const first = next(fresh);
  assert.equal(first.seed.exposures[0].through, null);
  assert.equal(first.run.steps[0].cue, undefined);
  const second = seed(2, [{ ...exposure(2, [{ ...report, recorded: date(2) }]), through: date(1) }]);
  second.actors = fresh.actors;
  assert.equal(next(second, first).run.steps[1].cue, undefined);
});

test("an existing report without a record timestamp retains its dated receipt on replay", () => {
  const first = next(seed(1, [exposure(1)]));
  const saved = JSON.parse(JSON.stringify(first));
  const second = next(seed(2, []), saved);
  assert.equal(second.run.steps[0].cue?.id, report.id);
  assert.equal(second.run.steps[0].cue?.recorded, undefined);
  assert.deepEqual(second.seed.exposures, first.seed.exposures);
});

test("reject duplicate, foreign and future inputs before they can change a parent replay", () => {
  const first = next(seed(1, [exposure(1)]));
  const badParents: ((p: DailyResult) => void)[] = [
    p => { p.seed.exposures[0].day = 2; },
    p => { p.seed.exposures[0].actor = "other"; },
    p => { p.seed.exposures[0].through = date(2); },
    p => { p.seed.exposures[0].cues[0].recorded = date(2); },
    p => { p.seed.exposures.push(exposure(1)); },
    p => { p.seed.directorBeats = [{ id: "late", day: 2, intensity: 1, origin: "director",
      basis: "fiction", actors: [actor.id], text: "A later event." }]; },
    p => { p.seed.reportReach = { start: 1, day: 1,
      people: [{ actor: actor.id, encountered: [["late",2]], seen: [], approved: [] }] }; },
  ];
  for (const change of badParents) {
    const bad = structuredClone(first);
    change(bad);
    assert.throws(() => next(seed(2, []), bad), /history/);
  }
  assert.throws(() => next(seed(1, [exposure(1),exposure(1)])), /Duplicate/);
});

test("the exact report edition carries its actual retrieval and snapshot cutoff separately from publication", () => {
  const input: Raw = {
    actors: [actor], anchor: date(1), day: 1, today: date(4), regions: [], rules: [], prices: [], surveys: {},
    influences: [], desk: { day: 1, markets: [], stakes: [], links: [] },
    snapshots: [{ character_id: actor.id, run_date: date(1), updated_at: date(3) + "T00:05:00Z", items: [{
      item_id: "research", key: "research:2", version: 2, source_id: "wire", source: "Wire", url: null,
      title: "Competitive pressure erodes artificial intelligence laboratory safety standards",
      published_at: date(1) + "T05:00:00Z", retrieved_at: date(2) + "T05:00:00Z", propose: true, matched: [],
    }] }],
  };
  const withUpdate = makeSeed(input).exposures.filter(e => e.cues.length);
  assert.equal(withUpdate.length, 1);
  assert.equal(withUpdate[0].day, 3);
  assert.equal(withUpdate[0].cues[0].date, date(1));
  assert.equal(withUpdate[0].cues[0].recorded, date(3));
  delete input.snapshots[0].updated_at;
  const original = makeSeed(input).exposures.find(e => e.cues.length)!;
  assert.equal(original.day, 2);
  assert.equal(original.cues[0].recorded, date(2));
});
