import assert from "node:assert/strict";
import test from "node:test";
import { morningPath } from "../../lib/rehearsal/morning";
import { rehearseDay, type DailyResult, type Slot } from "../../lib/rehearsal/daily";
import { findings } from "../../lib/rehearsal/writer-packet";
import { enact } from "../../lib/rehearsal/aftermath";
import type { Actor, Exposure, Seed } from "../../lib/rehearsal/types";
import type { DirectorBeat } from "../../lib/rehearsal/director-beats";

const date = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10);
const reload = <T>(obj: T): T => JSON.parse(JSON.stringify(obj));
const actor = (name: string, kind: "Fear" | "Aspiration", partner?: string): Actor => ({
  id: name, name, role: "supporting", stress: 0, happiness: 0, restStress: 0, restHappiness: 0,
  rate: 0, threshold: 65, scored: false, views: partner ? [{ partner, trust: 62 }] : [],
  concerns: [{ id: name, title: "Review", kind, test: "Verify", intensity: 65, fade: 0 }],
});
const fresh = (day: number): Seed => ({
  day, anchor: date(1), today: date(day), regions: [], exposures: [],
  actors: [actor("Joe", "Fear", "Ari"), actor("Ari", "Aspiration", "Joe"), actor("Beth", "Fear")],
});
const slot = (day: number, opening = 1): Slot => ({
  project: "film", generation: "branch", id: "D" + day, run_date: date(day), opening, day,
  beat_version: 0, parent_id: day === 1 ? null : "D" + (day - 1),
});
function next(day: number, previous: DailyResult | null, seed = fresh(day), beats: DirectorBeat[] = [], opening = 1) {
  return rehearseDay(slot(day, opening), seed, { version: 0, beats }, reload(previous));
}
const beat = (day: number): DirectorBeat => ({
  day, id: "fiction" + day, text: "Missed connection", origin: "director", basis: "fiction", actors: ["Beth"], intensity: 2,
});
const report = (day: number): Exposure => ({
  day, actor: "Joe", through: date(day), coverage: true, surveys: [],
  cues: [{ id: "report-1", subject: "monitoring", title: "Monitoring", date: date(day), concern: "Joe",
    type: "Report", reason: "lead", angle: "evaluation", effect: "uncertain", stress: 0, happiness: 0 }],
});

test("a witnessed surprise changes tomorrow's choice across a server restart, without teaching a bystander", () => {
  const first = next(1, null);
  assert.equal(first.run.steps.length, 3);
  assert.ok(first.summary.learned.some(line => line.startsWith("Ari · Day 1") && line.includes("evidence")));
  const second = next(2, first);
  assert.deepEqual(second.summary.carried.sort(), first.summary.learned.sort());
  assert.ok(!second.summary.carried.some(line => line.includes("Beth")));
  const move = (r: DailyResult) => r.run.steps.find(s => s.day === 2 && s.actor === "Ari")?.goal?.tactic;
  assert.equal(move(second), "consult");
  const reset = rehearseDay({ ...slot(2, 2), parent_id: null, generation: "restart" }, fresh(2),
    { version: 0, beats: [] }, null);
  assert.equal(move(reset), "press");
  assert.deepEqual(next(2, first), second);
  first.summary.learned = ["Fabricated finding"];
  first.run.scenes = [];
  assert.deepEqual(next(2, first), second);
});

test("only elapsed inputs enter the replay, with dated evidence and no hypothetical controls", () => {
  const one = fresh(1);
  one.mistakeSeed = "alternate";
  one.directorBeats = [beat(1)];
  one.exposures = [report(1), report(2)];
  one.exposures[0].cues[0].date = date(2);
  const first = next(1, null, one, [beat(2)]);
  assert.equal(first.seed.exposures.length, 1);
  assert.deepEqual(first.seed.exposures[0].cues, []);
  assert.equal(first.seed.mistakeSeed, undefined);
  assert.deepEqual(first.seed.directorBeats, []);
  const second = next(2, first, fresh(2), [beat(2)]);
  assert.ok(second.run.steps.every(s => !s.cue));
  assert.equal(second.run.steps.filter(s => s.directorBeats?.length).length, 1);
  assert.equal(second.run.steps.find(s => s.day === 2 && s.actor === "Beth")?.stress, 14);
  const third = next(3, second);
  assert.match(third.summary.note!, /removed/);
  assert.equal(third.seed.day, 3);
  assert.deepEqual(third.summary.carried, []);
  assert.equal(third.run.steps.find(s => s.actor === "Beth")?.stress, 0);
});

test("pending private lab replies arrive on their original date and only for the observer who earned one", () => {
  const one = fresh(1);
  one.exposures = [report(1)];
  let result = next(1, null, one);
  const expected = enact(result.seed, { learning: true }).path;
  const deliveries = expected.steps.filter(s => s.labReplies?.length);
  assert.equal(deliveries.length, 1);
  const due = deliveries[0].day;
  assert.ok(due > 1);
  for (let d = 2; d <= due + 1; d++) {
    result = next(d, result);
    assert.deepEqual(reload(result.run.steps), reload(expected.steps.filter(s => s.day <= d)));
    assert.equal(result.summary.learned.some(l => l.includes("Lab · ")), d === due);
  }
  assert.ok(result.summary.carried.some(l => l.startsWith("Joe · Day " + due) && l.includes("Lab · ")));
  assert.ok(!result.summary.carried.some(l => l.startsWith("Beth") && l.includes("Lab · ")));
});

test("reject unrelated, missing or stale parent rows and never consume a changed event version", () => {
  const first = next(1, null);
  for (const change of [{ id: "wrong" }, { project: "other" }, { generation: "old" }, { runDate: date(2) }])
    assert.throws(() => next(2, { ...first, ...change }));
  assert.throws(() => next(2, null));
  assert.throws(() => rehearseDay(slot(2), fresh(2), { version: 1, beats: [] }, first));
  const updated = fresh(2);
  updated.actors[0].views[0].trust = 1;
  assert.match(next(2, first, updated).summary.note!, /starting state/);
  const advanced = next(2, first, fresh(2), [], 2);
  assert.equal(advanced.seed.day, 1);
  assert.ok(advanced.summary.carried.length);
  const jump = rehearseDay({ ...slot(9, 9), parent_id: first.id }, fresh(9), { version: 0, beats: [] }, first);
  assert.match(jump.summary.note!, /clock/);
  assert.equal(jump.seed.day, 9);
});

test("a normal fade, late event or change of opening does not rewrite an elapsed day", () => {
  const day1 = fresh(1), day2 = fresh(2);
  day1.actors[0].concerns[0].fade = day2.actors[0].concerns[0].fade = 2;
  day2.actors[0].concerns[0].intensity -= 2;
  const first = next(1, null, day1);
  const second = next(2, first, day2, [beat(1)]);
  assert.equal(second.seed.day, 1);
  assert.deepEqual(second.seed.directorBeats, []);
  assert.match(second.summary.note!, /added after/);
  const saved = next(1, null, fresh(1), [beat(1), beat(2)]);
  const moved = next(2, saved, fresh(2), [], 2);
  assert.deepEqual(moved.seed.directorBeats, [beat(1)]);
  assert.equal(next(3, moved, fresh(3), [], 2).seed.day, 1);
});

test("day 31 can continue the private history without extending the interactive rehearsal", () => {
  let result = next(1, null);
  for (let d = 2; d <= 31; d++) result = next(d, result, fresh(d), d === 31 ? [beat(31)] : [], d);
  assert.equal(result.run.steps.length, 31 * 3);
  assert.equal(result.run.steps.at(-1)?.day, 31);
  assert.equal(enact(fresh(1)).path.steps.length, 30 * 3);
  assert.throws(() => enact(fresh(1), { elapsedDays: 0 }));
  assert.throws(() => enact(fresh(1), { elapsedDays: 2, extension: 2 }));
});

test("a saved-day packet takes the selected observer's prior lesson without a later discovery or the reverse view", () => {
  const second = next(2, next(1, null));
  const { seed, run } = next(3, second);
  const packet = findings({ seed, run, learning: true, sources: "both", backfill: false, plans: [], savedThrough: 3 },
    { day: 2, actor: "Ari", question: "Follow Ari", followUps: [], stakes: [] });
  assert.match(packet, /Ari · Day 1 · Expected Joe/);
  assert.doesNotMatch(packet, /Joe · Day 1 · Expected Ari|Day 3|Beth/);
});

test("the morning brief links a changed choice to the right observer and a single return scene", () => {
  const first = next(1, null);
  assert.equal(first.summary.morning?.opening, true);
  const second = next(2, first);
  const brief = second.summary.morning!;
  assert.equal(brief.previousDate, first.runDate);
  assert.equal(brief.opening, false);
  assert.match(brief.changes.find(c => c.name === "Ari")!.lines.join(" "), /Joe asked for evidence.*Ari asked for help/);
  assert.match(brief.changes.find(c => c.name === "Joe")!.lines.join(" "), /Expected Ari to press.*asked for help/);
  assert.ok(!brief.changes.some(c => c.name === "Beth"));
  assert.equal(brief.question, "When Ari asks for help, does Joe insist on seeing the evidence first?");
  assert.deepEqual(brief.events, []);
  const path = morningPath(second.seed, second.run, 2)!;
  assert.equal(path.day, 2);
  assert.equal(path.scene?.day, 2);
  assert.equal(path.question, brief.question);
  const packet = findings({ seed: second.seed, run: second.run, learning: true, sources: "both", backfill: false,
    plans: [], savedThrough: 2 }, path);
  assert.ok(packet.includes("Chosen path · day 2 · " + brief.question));
});

test("only today's delivered director beats appear and the readings remain fictional", () => {
  const dayTwo = { ...beat(2), text: "A test flight is diverted.", actors: ["Joe", "Beth"],
    links: [{ actor: "Joe", concern: "Joe", reading: "responsibility" as const }] };
  const beats = [beat(1), dayTwo, beat(3), { ...beat(2), id: "missing", actors: ["Gone"] }];
  const first = next(1, null, fresh(1), beats);
  const second = next(2, first, fresh(2), beats);
  const brief = second.summary.morning!;
  assert.equal(brief.events.length, 1);
  assert.equal(brief.events[0].text, dayTwo.text);
  assert.deepEqual(brief.events[0].participants.map(p => p.name + " · " + p.reading).sort(),
    ["Beth · General pressure", "Joe · Personal responsibility"]);
  assert.doesNotMatch(JSON.stringify(brief.changes), /responsibility|diverted/);
  const withdrawn = next(3, second);
  assert.equal(withdrawn.summary.morning?.opening, true);
  assert.equal(withdrawn.summary.morning?.previousDate, undefined);
});

test("a quiet morning can offer direction without inventing a lesson or a performed scene", () => {
  const seed = fresh(1);
  seed.actors = [{ ...seed.actors[2], concerns: [] }];
  const first = next(1, null, seed);
  assert.deepEqual(first.summary.morning?.changes, []);
  assert.deepEqual(first.summary.morning?.events, []);
  assert.equal(morningPath(first.seed, first.run, 1), undefined);
  assert.match(first.summary.morning!.question, /\?$/);
  assert.equal(first.run.scenes.length, 0);
});
