import test from "node:test";
import assert from "node:assert/strict";
import { castContext, readCastContext } from "../../lib/characters/cast-context";
import type { CastRow } from "../../lib/characters/cast-review";

const person: CastRow = {
  character: "a",
  name: "A",
  role: "supporting",
  stress: 20,
  happiness: 5,
  threshold: 70,
  approved: null,
  preview: null,
};
const fear = {
  character_id: "a",
  id: "f",
  root_id: "f",
  day: 1,
  seq: 1,
  action: "open" as const,
  intensity: 60,
  kind: "Fear" as const,
  title: "Loss",
  fade: 5,
  use_in_room: false,
  withdrawn_at: null,
  note: "Private reason",
};

test("opening day shows only the cast's actual scores and active concern summaries", () => {
  const result = castContext([person, { ...person, character: "b", role: "featured" }], 1, [fear], [], []);
  assert.deepEqual(result, [
    {
      character: "a",
      name: "A",
      stress: 20,
      happiness: 5,
      previous: null,
      concerns: [{ kind: "Fear", title: "Loss", intensity: 60 }],
    },
  ]);
});

test("previous scores sum the character's earlier changes before clamping each axis", () => {
  const starts = [{ character_id: "a", start_stress: 90, start_happiness: -90 }];
  const changes = [
    { character_id: "a", day: 1, d_stress: 20, d_happiness: -20 },
    { character_id: "a", day: 2, d_stress: -15, d_happiness: 1 },
    { character_id: "a", day: 3, d_stress: -75, d_happiness: 114 },
    { character_id: "b", day: 1, d_stress: 1, d_happiness: 2 },
  ];
  const [a, b] = castContext([person, { ...person, character: "b" }], 3, [], starts, changes);
  assert.deepEqual(a.previous, { stress: 95, happiness: -100 });
  assert.deepEqual(b.previous, { stress: 1, happiness: 2 });
  assert.equal(a.stress, person.stress);
});

test("open concerns respect story day, fading, resolution, withdrawals and character boundaries", () => {
  const [a] = castContext(
    [person],
    3,
    [
      fear,
      { ...fear, id: "2", seq: 2, day: 2, action: "resolve", intensity: 0, withdrawn_at: "today" },
      { ...fear, id: "3", seq: 3, day: 4, action: "resolve", intensity: 0 },
      { ...fear, id: "h", root_id: "h", seq: 4, kind: "Aspiration", title: "Home", intensity: 82 },
      { ...fear, id: "d", root_id: "d", seq: 5, intensity: 10 },
      { ...fear, id: "r", root_id: "r", seq: 6 },
      { ...fear, id: "7", root_id: "r", seq: 7, day: 3, action: "resolve", intensity: 0 },
      { ...fear, character_id: "b", id: "other", root_id: "other", seq: 8 },
    ],
    [],
    [],
  );
  assert.deepEqual(a.concerns, [
    { kind: "Aspiration", title: "Home", intensity: 72 },
    { kind: "Fear", title: "Loss", intensity: 50 },
  ]);
});

test("an incomplete second history page rejects the comparison instead of showing partial concerns", async () => {
  const query = {
    from(table: string) {
      assert.equal(table, "character_concerns");
      return this;
    },
    select() {
      return this;
    },
    eq(key: string, value: string) {
      assert.deepEqual([key, value], ["project_id", "film"]);
      return this;
    },
    in(key: string, ids: string[]) {
      assert.deepEqual([key, ids], ["character_id", ["a"]]);
      return this;
    },
    lte(key: string, day: number) {
      assert.deepEqual([key, day], ["day", 1]);
      return this;
    },
    is() {
      return this;
    },
    order() {
      return this;
    },
    range(from: number, to: number) {
      assert.equal(to, from + 499);
      return from === 0 ? { data: Array(500).fill(fear) } : { error: "Unavailable" };
    },
  };
  const db = query as unknown as Parameters<typeof readCastContext>[0];
  await assert.rejects(readCastContext(db, "film", 1, [person]), /Cast history unavailable/);
});
