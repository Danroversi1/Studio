import assert from "node:assert/strict";
import test from "node:test";
import type { BubbleEntry } from "../../lib/bubbles/select";
import { makeSeed, type Raw } from "../../lib/rehearsal/sources";
import type { Actor, ReportReach } from "../../lib/rehearsal/types";

const date = (d: number) => "2026-11-" + (19 + d);
const actor = (id: string): Actor => ({
  id, name: id, role: "supporting", stress: 0, happiness: 0, restStress: 0, restHappiness: 0,
  rate: 20, threshold: 60, scored: false, views: [],
  concerns: [{ id, title: "Can my published account preserve uncertainty?", kind: "Fear",
    test: "Keep caveats visible to readers.", intensity: 60, fade: 0 }],
});
const report = (id: string, title: string, version = 1): BubbleEntry => ({
  item_id: id, key: id + ":" + version, version, title, source_id: "wire", source: "Wire",
  published_at: null, retrieved_at: date(1) + "T02:00:00Z", propose: true, matched: [], url: null,
});
const early = report("first", "AI may have solved the hardest problem in mathematics");
const late = report("next", "AI has conquered mathematics’ biggest challenge");
const feed = (actor: string, d: number, ...items: BubbleEntry[]) =>
  ({ character_id: actor, run_date: date(d), items });
function raw(day: number, prior?: ReportReach): Raw {
  return {
    day, anchor: date(1), today: date(4), regions: [], actors: [actor("A"), actor("B")],
    desk: { day, markets: [], stakes: [], links: [] }, influences: [], prices: [], rules: [], surveys: {},
    snapshots: [feed("A", 1, early), feed("A", 2, late), feed("B", 2, early, late)],
    schedule: { prior: prior && JSON.parse(JSON.stringify(prior)) },
  };
}

test("scheduled matching remembers a private report across days without peeking at the forecast", () => {
  const input = raw(1);
  const first = makeSeed(input);
  assert.equal(first.exposures.length, 2);
  assert.equal(first.reportReach!.people[0].encountered.length, 1);
  assert.deepEqual(first.reportReach!.people[1].encountered, []);
  const second = makeSeed(raw(2, first.reportReach));
  assert.equal(second.exposures[0].cues[0].earlier?.reached, 1);
  assert.equal(second.exposures[0].cues[0].earlier?.title, early.title);
  assert.deepEqual(second.exposures[1].cues, []);
  const third = raw(3, second.reportReach);
  third.snapshots.push(feed("A", 3, report("syndication", late.title)));
  assert.ok(makeSeed(third).exposures.every(e => !e.cues.length));
  delete input.schedule;
  const interactive = makeSeed(input);
  assert.ok(!("reportReach" in interactive));
  assert.deepEqual([...first.exposures, ...second.exposures],
    [1, 2].flatMap(day => interactive.exposures.filter(e => e.day === day)));
});

test("corrections cannot retroactively create comparisons, and a skipped day breaks the source history", () => {
  const prior = makeSeed(raw(1)).reportReach;
  const next = raw(2, prior);
  next.snapshots[0].items = [report("first", early.title, 2)];
  assert.deepEqual(makeSeed(next).exposures[0].cues, []);
  const jumped = makeSeed(raw(3, prior));
  assert.equal(jumped.reportReach?.start, 3);
  assert.deepEqual(jumped.exposures[0].cues, []);
});
