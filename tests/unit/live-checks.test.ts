import assert from "node:assert/strict";
import test from "node:test";
import { enact } from "../../lib/rehearsal/daily-aftermath";
import { rehearseDay, type DailyResult } from "../../lib/rehearsal/daily";
import { witnessedRequests } from "../../lib/rehearsal/retest-schedule";
import { watchTimeline } from "../../lib/rehearsal/watch";
import type { Actor, Cue, Exposure, Run } from "../../lib/rehearsal/types";
import type { DailySeed as Seed } from "../../lib/rehearsal/daily-seed";

const date = (day: number) => "2026-01-" + String(day).padStart(2, "0");
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const turn = (path: Run, day: number, actor = "A") => path.steps.find(s => s.actor === actor && s.day === day)!;
function actor(id: string): Actor {
  return { id, name: id, role: "supporting", stress: 0, happiness: 0, restStress: 0, restHappiness: 0,
    rate: 0, threshold: 90, scored: false, views: [], concerns: [{ id: "check", title: "Review",
      kind: id === "A" ? "Fear" : "Aspiration", test: "An independent review confirms the result.",
      intensity: 70, fade: 0 }] };
}
function report(actor: string, version: number, day = 1, angle: Cue["angle"] = "evaluation"): Exposure {
  return { day, actor, through: date(day), coverage: true, surveys: [], cues: [{ id: "version-" + version,
    subject: "monitoring", title: "Monitoring", date: date(day), concern: "check",
    type: "Report", reason: "lead", angle, effect: actor === "A" ? "uncertain" : "raise",
    stress: 0, happiness: 0 }] };
}
function opening(version: number, angle: Cue["angle"] = "evaluation"): Seed {
  const a = actor("A");
  a.concerns.push({ id: "time", title: "Time", kind: "Aspiration", test: "Meet.", intensity: 35, fade: 0 });
  return { today: date(12), day: 1, actors: [a, actor("B")], routeLearning: true, routeVersion: 2,
    emotionalFeedback: true, relationshipLearning: true, interpretSilence: true,
    anchor: date(1), regions: [], exposures: ["A", "B"].map(id => report(id, version, 1, angle)) };
}
const run = (seed: Seed, omit?: string) => enact(seed, { elapsedDays: 12, learning: true, omit }).path;

test("a usable result only frees its owner's agenda after delivery, including saved daily replay", () => {
  // Both synthetic report versions arrive on day 7, one matching and one differing.
  for (const version of [1, 2]) {
    const seed = opening(version), original = copy(seed), path = run(seed);
    assert.deepEqual(seed, original);
    const requests = witnessedRequests(seed, path);
    assert.equal(requests.length, 1);
    const request = requests[0];
    assert.equal(request.actor, "A");
    assert.equal(turn(path, 7).labReplies?.[0].request, request.id);
    assert.match(turn(path, 7).labReplies![0].text, version === 1 ? /same/ : /differed/);
    assert.equal(turn(path, 7).goal?.concern, "check");
    assert.equal(turn(path, 8).goal?.concern, "time");
    assert.match(turn(path, 8).turn!.why, /comparison is complete.*wider question remains open/);
    assert.equal(turn(path, 8, "B").goal?.concern, "check");
    assert.equal(turn(path, 7, "B").labReplies, undefined);
    const legacy = run({ ...seed, routeVersion: undefined });
    assert.deepEqual(run({ ...seed, routeLearning: undefined }), legacy);
    assert.deepEqual(path.steps.filter(s => s.day <= 7), legacy.steps.filter(s => s.day <= 7));
    assert.equal(turn(legacy, 8).goal?.concern, "check");
    assert.equal(turn(legacy, 8).burden, turn(path, 8).burden);
    assert.equal(turn(run(seed, request.id), 8).goal?.concern, "check");

    let saved: DailyResult | null = null;
    for (let day = 1; day <= 9; day++) {
      const fresh = { ...seed, day, today: date(day), exposures: day === 1 ? seed.exposures : [] };
      saved = rehearseDay({ project: "film", generation: "v2", id: String(day),
        parent_id: day === 1 ? null : String(day - 1), opening: 1, beat_version: 0,
        run_date: fresh.today, day }, fresh, { version: 0, beats: [] }, copy(saved));
      assert.deepEqual(copy(saved.run.steps), copy(path.steps.filter(s => s.day <= day)));
      if (day === 7) turn(saved.run, 7).labReplies = undefined; // History reconstructs the actual receipt.
    }
    const row = watchTimeline(saved!.seed, saved!.run, saved!.run)[7].rows.find(r => r.actor === "A")!;
    assert.equal(row.aim, "Time");
    assert.match(row.reason, /comparison is complete/);
  }
});

test("no filing, a declined slot, an incomplete pair or a wider question cannot close the task", () => {
  const alone = opening(1);
  alone.actors.pop();
  const path = run(alone);
  assert.equal(witnessedRequests(alone, path).length, 0);
  assert.ok(path.steps.every(s => s.goal?.concern === "check" && !s.labReplies));
  for (const seed of [opening(0), opening(5), opening(1, "standard"), opening(2, "release")]) {
    const played = run(seed);
    assert.ok(played.steps.some(s => s.actor === "A" && s.labReplies));
    assert.deepEqual(played, run({ ...seed, routeVersion: undefined }));
  }
});

test("a new edition reopens the concern and a stale reply cannot close the new check", () => {
  for (const day of [6, 7, 9]) {
    const seed = opening(1);
    seed.exposures.push(report("A", 5, day)); // Newer edition cannot yield a usable pair.
    const path = run(seed);
    assert.ok(turn(path, 7).labReplies);
    assert.equal(turn(path, 8).goal?.concern, day < 9 ? "check" : "time");
    assert.equal(turn(path, day).cue?.id, "version-5");
    assert.equal(turn(path, 10).goal?.concern, "check");
  }
  const linked = opening(1);
  linked.directorBeats = [{ id: "cue", day: 9, text: "A fresh concern", basis: "fiction", origin: "director",
    actors: ["A"], intensity: 1, links: [{ actor: "A", concern: "check", reading: "doubt" }] }];
  assert.equal(turn(run(linked), 9).goal?.concern, "check");
});

test("an otherwise free actor can still handle the result once without reviving the completed task", () => {
  const seed = opening(1);
  seed.actors[0].concerns.pop();
  const path = run(seed);
  assert.ok(path.steps.filter(s => s.actor === "A" && s.day > 7).every(s => !s.goal));
  assert.equal(path.steps.filter(s => s.actor === "A" && s.dispatch).length, 1);
  assert.equal(turn(path, 8).dispatch?.recipient, "B");
  assert.equal(turn(path, 9, "B").inbox?.[0].request, turn(path, 7).labReplies?.[0].request);
  seed.actors[0].concerns[0].sharing = { shareable: "no", outside: true };
  const privateResult = run(seed);
  assert.equal(turn(privateResult, 8).dispatch?.recipient, undefined);
  assert.ok(privateResult.steps.every(s => !s.inbox));
  seed.intentPolicy = { version: 1, moves: [{ actor: "A", concern: "check", tactic: "pause" }] };
  const held = run(seed);
  assert.ok(turn(held, 7).labReplies);
  assert.ok(held.steps.every(s => s.actor !== "A" || !s.dispatch));
});
