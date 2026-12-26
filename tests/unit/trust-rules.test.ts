import assert from "node:assert/strict";
import { test } from "node:test";
import { rehearseDay, rehearseWithReadings, type DailyResult, type Slot } from "../../lib/rehearsal/daily";
import { relationshipPolicy } from "../../lib/rehearsal/frames";
import type { EncounterReader } from "../../lib/rehearsal/reading-types";
import { trustRules } from "../../lib/rehearsal/trust-rules";
import type { DailySeed as Seed } from "../../lib/rehearsal/daily-seed";
import type { Actor, Step } from "../../lib/rehearsal/types";
import type { ProposedMove } from "../../lib/characters/reasoning-types";

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));
type Act = "together" | "cancelled" | "withdrawn";
function evening(book: ReturnType<typeof trustRules>, act: Act, day = 1) {
  const step = { actor: "Sam", day, routeNotes: [{ type: "attendance", day, partner: "Lee", act }] } as unknown as Step;
  book.observe([step]);
  return step.routeNotes!.flatMap(n => n.type === "trust" ? [n.change] : []);
}

test("faith survives one let-down, ends with the second and returns after a kept evening", () => {
  const book = trustRules();
  assert.deepEqual(evening(book, "withdrawn"), ["hurt"]);
  assert.equal(book.doubts("Sam", "Lee"), false);
  assert.deepEqual(evening(book, "withdrawn"), ["lost"]);
  assert.equal(book.doubts("Sam", "Lee"), true);
  assert.equal(book.doubts("Lee", "Sam"), false);
  assert.deepEqual(evening(book, "together"), ["restored"]);
  assert.equal(book.doubts("Sam", "Lee"), false);
});

test("a good history buys patience, and a longer bad spell uses it up", () => {
  const book = trustRules();
  for (let i = 0; i < 5; i++) evening(book, "together");
  assert.deepEqual(evening(book, "withdrawn"), ["hurt"]);
  assert.deepEqual(evening(book, "withdrawn"), ["hurt"]);
  assert.deepEqual(evening(book, "withdrawn"), ["lost"]);
});

test("cancelling yourself, or a kept evening with nothing to ease, changes nothing", () => {
  const book = trustRules();
  for (let i = 0; i < 5; i++) assert.deepEqual(evening(book, "cancelled"), []);
  assert.deepEqual(evening(book, "together"), []);
  assert.equal(book.doubts("Sam", "Lee"), false);
});

function opening(day: number, trust: boolean, routes = true) {
  const actors: Actor[] = ["Sam", "Lee"].map(id => ({ id, name: id, role: "supporting",
    threshold: 90, stress: 0, restStress: 0, rate: 10, scored: false, views: [],
    happiness: 0, restHappiness: 0, concerns: [{ id: id + "-date", title: "Protect the evening",
      test: "Agree on a date.", kind: "Aspiration", intensity: 80, fade: 0 }] }));
  const relationships = relationshipPolicy("story", actors, [
    { project_id: "story", kind: "home", hub_id: "Lee", other_id: "Sam", concern_id: "Sam-date",
      revision: 1, hub_revision: 1, other_revision: 1, policy: {
        hub: { behavior: "protect", knowledge: "knows", outlook: "open", rule: 1 },
        other: { behavior: "ask", knowledge: "knows", outlook: "open", rule: 1 } } },
  ]);
  const seed: Seed = { actors, relationships, day, today: "2026-01-0" + day, anchor: "2026-01-01",
    regions: [], exposures: [], intentPolicy: { version: 1, moves: [] },
    ...(routes && { routeLearning: true as const, routeVersion: 2 as const }), ...(trust && { trustRules: true as const }) };
  return seed;
}
function cue(seed: Seed) {
  seed.exposures.push({ actor: "Sam", day: seed.day, through: seed.today, coverage: true, surveys: [],
    cues: [{ type: "Report", concern: "Sam-date", id: "r" + seed.day, date: seed.today,
      title: "A local event", subject: "evening", effect: "raise", stress: 0, happiness: 0, reason: "Availability" }] });
  return seed;
}
function reader(sam: ProposedMove | null, lee: ProposedMove | null): EncounterReader {
  return async o => {
    const nextMove = o.self.id === "Sam" ? sam : lee;
    return nextMove && { nextMove, interpretation: "I still have a question.", question: "What can we change?",
      why: "I heard the answer.", rule: 1, evidence: ["witnessed", "aim"] };
  };
}
const slot = (seed: Seed, prior: DailyResult | null): Slot => ({ project: "story", generation: "gen",
  id: "run" + seed.day, parent_id: prior?.id ?? null, day: seed.day, opening: 1, run_date: seed.today, beat_version: 0 });
const none = { version: 0, beats: [] };

// Lee agrees to an evening and cancels it, twice. Then Sam asks and Lee puts it off.
async function history(trust: boolean, routes = true) {
  const days: [ProposedMove | null, ProposedMove | null, boolean][] = [
    ["plan", "plan", false], ["plan", "pursue", false], [null, null, false],
    ["plan", "plan", true], ["plan", "pursue", false], [null, null, false],
    ["ask", "pause", true], [null, null, false], [null, null, true]];
  const results: DailyResult[] = [];
  for (const [i, [sam, lee, news]] of days.entries()) {
    const seed = opening(i + 1, trust, routes);
    const prior = results.at(-1) ?? null;
    results.push(await rehearseWithReadings(slot(seed, prior), news ? cue(seed) : seed, none, copy(prior), reader(sam, lee)));
  }
  return results;
}
const cancelled = (r: DailyResult) => r.run.scenes.filter(s => s.appointment).map(s => s.day);
const sam = (r: DailyResult, day: number) => r.run.scenes.find(s => s.day === day)!.perspective!.sides[0];

test("after two cancelled evenings the same delay changes what Sam asks next", async () => {
  const on = (await history(true)).at(-1)!, off = (await history(false)).at(-1)!;
  assert.deepEqual(cancelled(on), [3, 6]);
  assert.deepEqual(cancelled(off), [3, 6]);
  const notes = on.run.steps.flatMap(s => s.routeNotes?.filter(n => n.type === "trust") ?? []);
  assert.deepEqual(notes, [{ type: "trust", day: 3, partner: "Lee", change: "hurt" },
    { type: "trust", day: 6, partner: "Lee", change: "lost" }]);
  assert.equal(sam(on, 8).action, sam(off, 8).action);
  assert.match(sam(on, 9).action, /asked for a date they could count on this time/);
  assert.match(sam(off, 9).action, /asked when they could make time for each other/);
});

test("the brief says so in words, and a saved history replays to the same result", async () => {
  const days = await history(true);
  assert.match(JSON.stringify(days[5].summary.morning), /Now goes by the record, not their word/);
  assert.deepEqual(copy(rehearseDay(slot(opening(6, true), days[4]), opening(6, true), none, copy(days[4]))).run, copy(days[5]).run);
});

test("off by default, off without route learning, and pinned for the whole rehearsal", async () => {
  const off = await history(false);
  assert.doesNotMatch(JSON.stringify(off), /trustRules|"type":"trust"/);
  const alone = (await history(true, false)).at(-1)!, neither = (await history(false, false)).at(-1)!;
  assert.deepEqual(copy(alone.run), copy(neither.run));
  const late = rehearseDay(slot(opening(2, true), off[0]), opening(2, true), none, copy(off[0]));
  assert.equal(late.seed.trustRules, undefined);
});

test("the pair encounters see a doubted partner, and the approved view stays as it was", () => {
  const book = trustRules(), [one, two] = opening(1, true).actors;
  const [seen] = book.inView([one, two]);
  assert.deepEqual(seen.views, []);
  evening(book, "withdrawn"), evening(book, "withdrawn");
  assert.deepEqual(seen.views, [{ partner: "Lee", trust: 30 }]);
  assert.deepEqual(one.views, []);
});
