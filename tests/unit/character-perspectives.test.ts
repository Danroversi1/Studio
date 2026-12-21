import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { perspectiveDesk, readPerspectives } from "../../lib/characters/perspective-data";
import { performanceMemory } from "../../lib/characters/concern-data";
import type { PerformanceEntry } from "../../lib/characters/concerns";
import {
  actingNotes,
  predictions,
  startingMemory,
  perspectivesAt,
  type Perspective,
} from "../../lib/characters/perspectives";
import { createMemory, remember } from "../../lib/rehearsal/memory";
import { run } from "../../lib/rehearsal/engine";
import type { Actor, Cue, Pressure, Seed } from "../../lib/rehearsal/types";

const target = { project: "film", character: "a" };
const partners = new Map([
  ["b", "Birch"],
  ["c", "Cedar"],
]);
const root: PerformanceEntry = {
  id: "root",
  root_id: "root",
  day: 1,
  seq: 1,
  action: "open",
  title: "Check the agreement",
  intensity: 50,
  fade: 0,
  kind: "Fear",
  use_in_room: false,
  withdrawn_at: null,
};
const source: PerformanceEntry = { ...root, id: "e", seq: 2, day: 2, action: "reinforce", intensity: 60 };
const entries = [root, source];
const first: Perspective = {
  id: "first",
  day: 2,
  seq: 1,
  project_id: "film",
  character_id: "a",
  partner_id: "b",
  previous_id: null,
  source_id: source.id,
  interpretation: "The signature seemed rushed.",
  expectation: "ask for help",
  withdrawn_at: null,
  withdrawal_reason: null,
  use_in_room: true,
};
const later: Perspective = {
  ...first,
  id: "second",
  day: 3,
  seq: 2,
  previous_id: first.id,
  interpretation: "Maybe the signature was routine.",
  expectation: "hold back",
  use_in_room: false,
};
const at = (day: number, rows: Perspective[], history = entries) =>
  perspectivesAt(target, day, history, rows, new Set(partners.keys()));
const cue: Cue = {
  concern: "root",
  type: "Report",
  title: "Review of agreement delayed",
  id: "news",
  subject: "contract",
  date: "2026-12-09",
  effect: "uncertain",
  stress: 0,
  happiness: 0,
  reason: "Matched",
};
const pressure: Pressure = {
  id: root.id,
  title: root.title!,
  intensity: 50,
  kind: "Fear",
  test: "Review the contract",
  fade: 0,
};

test("Dated corrections keep the original entry and use the last active revision in sequence", () => {
  const correction = {
    ...later,
    id: "third",
    seq: 3,
    previous_id: later.id,
    expectation: "press for a decision",
  };
  const rows = [correction, first, later];
  assert.deepEqual(at(1, rows), []);
  assert.deepEqual(at(2, rows), [{ first, latest: first }]);
  assert.deepEqual(at(3, rows), [{ first, latest: correction }]);
  assert.deepEqual(predictions(at(3, rows)), [{ target: "b", expected: "press", day: 3 }]);
  assert.deepEqual(at(3, [first, later, { ...correction, withdrawn_at: "now" }]), [{ first, latest: later }]);
  assert.equal(rows[0].id, "third");
});

test("No cross-film, reverse, self, archived, orphan, future or withdrawn evidence", () => {
  for (const r of [
    { ...first, project_id: "other" },
    { ...first, character_id: "b" },
    { ...first, partner_id: "a" },
    { ...first, partner_id: "gone" },
    { ...first, expectation: "invent a fact" },
    { ...first, day: 1 },
    later,
    { ...first, withdrawn_at: "now" },
  ])
    assert.deepEqual(at(5, [r]), []);
  for (const history of [
    [source],
    [root],
    [{ ...root, withdrawn_at: "now" }, source],
    [root, { ...source, withdrawn_at: "now" }],
  ])
    assert.deepEqual(at(4, [first], history), []);
  assert.deepEqual(at(4, [first, { ...later, partner_id: "c" }]), []);
});

test("Only one guess per partner. The most recent opt-out also suppresses the older room cue", () => {
  const other = { ...first, id: "other", source_id: root.id, day: 1, seq: 0 };
  assert.deepEqual(predictions(at(4, [other, first, later])), [{ target: "b", day: 3, expected: "pause" }]);
  assert.deepEqual(actingNotes(at(4, [other, first, later]), partners), []);
  const views = at(4, [first, { ...other, partner_id: null, expectation: null }]);
  assert.deepEqual(actingNotes(views, partners, "c"), [{ day: 1, interpretation: first.interpretation }]);
  assert.deepEqual(actingNotes(views, partners, "b")[0], {
    day: 2,
    partner: "Birch",
    expects: "ask for help",
    interpretation: first.interpretation,
  });
});

function fakeRoom(rows: Perspective[] | null, code = "42P01") {
  return createClient("https://db.invalid", "dummy", {
    global: {
      fetch: async (input) => {
        const { pathname, searchParams: q } = new URL(String(input));
        assert.equal(q.get("project_id"), "eq.film");
        if (pathname.endsWith("entities"))
          return Response.json([
            { id: "b", name: "Birch" },
            { id: "c", name: "Cedar" },
          ]);
        assert.equal(q.get("character_id"), "eq.a");
        if (pathname.endsWith("character_perspectives"))
          return rows ? Response.json(rows) : Response.json({ code }, { status: 404 });
        assert.ok(!q.get("select")?.includes("note"));
        return Response.json([{ ...root, use_in_room: true }, source]);
      },
    },
  }) as unknown as Parameters<typeof performanceMemory>[0];
}

test("The signed-in room read strips source identifiers, old permissions, third-party readings and future text", async () => {
  const baseline = { private_subtext: [{ kind: "Fear", subject: root.title, intensity: 60 }] };
  const room = (rows: Perspective[] | null, partner?: string) =>
    performanceMemory(fakeRoom(rows), target, 2, 4, partner);
  assert.deepEqual(await room(null), baseline);
  assert.deepEqual(await room([first, later]), baseline);
  assert.deepEqual(await room([first], "c"), baseline);
  assert.deepEqual(await room([first], "b"), {
    ...baseline,
    private_impressions: [
      { day: 2, partner: "Birch", expects: "ask for help", interpretation: first.interpretation },
    ],
  });
});

test("A fresh report can challenge an authored reading without turning it into the report's meaning", () => {
  const memory = startingMemory(at(4, [first, later]), entries);
  const actor: Actor = {
    id: "a",
    name: "Ash",
    role: "supporting",
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    rate: 0,
    threshold: 60,
    scored: false,
    views: [],
    concerns: [{ ...pressure, memory }],
  };
  const seed: Seed = {
    actors: [actor],
    day: 4,
    today: cue.date,
    regions: [],
    anchor: null,
    exposures: [{ actor: actor.id, day: 4, through: cue.date, coverage: true, cues: [cue], surveys: [] }],
  };
  const [step] = run(seed).steps;
  assert.equal(step.recalled?.original.day, 2);
  assert.equal(step.recalled.first, first.interpretation);
  assert.equal(step.recalled.previous.reading, later.interpretation);
  assert.equal(step.recalled.previous.day, 3);
  assert.equal(step.recalled.current.title, cue.title);
  assert.match(step.impression!, /lead to check/);
  assert.equal(step.recalled.now, step.impression);
  assert.equal(step.goal?.tactic, "verify");
  assert.equal(step.stress, 0);
  assert.equal(run({ ...seed, exposures: [] }).steps[0].recalled, undefined);
  assert.deepEqual(run(seed).steps[0], step);
  assert.equal(createMemory(actor.concerns, 2).beliefs.size, 0);
});

test("Approved reinforcement and counter-evidence carry separate source days without extra writing", () => {
  assert.equal(startingMemory([], [root]), undefined);
  const counter: PerformanceEntry = {
    ...source,
    day: 5,
    id: "counter",
    seq: 3,
    action: "counter",
    intensity: 30,
  };
  const memory = startingMemory([], [...entries, counter]);
  const c = { ...pressure, memory };
  const state = createMemory([c], 6);
  const recall = remember(state, 6, cue, c)!;
  assert.match(recall.original.title, /Day 2$/);
  assert.match(recall.previous.title, /Day 5$/);
  assert.match(recall.previous.reading, /eased/);
  assert.equal(remember(state, 7, { ...cue, id: "another" }, c), undefined);
  assert.equal(createMemory([{ ...c, intensity: 0 }], 6).beliefs.size, 0);
});

test("Only a missing table hides the editor, while failed reads and empty history stay distinct", async () => {
  for (const code of ["42P01", "PGRST205"]) {
    const db = fakeRoom(null, code);
    assert.equal(await readPerspectives(db, target.project, 2, target.character), undefined);
    assert.equal(await perspectiveDesk(db, target, 2), undefined);
  }
  const failure = fakeRoom(null, "42501");
  await assert.rejects(readPerspectives(failure, target.project, 2, target.character), /unavailable/);
  assert.equal(await perspectiveDesk(failure, target, 2), null);
  assert.deepEqual((await perspectiveDesk(fakeRoom([]), target, 2))?.rows, []);
});
