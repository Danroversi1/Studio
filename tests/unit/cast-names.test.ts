import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveCastNames } from "../../lib/rehearsal/cast-names";
import { rehearseDay, type DailyResult } from "../../lib/rehearsal/daily";
import type { DailySeed } from "../../lib/rehearsal/daily-seed";
import { namedCast } from "../../lib/rehearsal/intentions";
import { openingMove } from "../../lib/rehearsal/opening-moves";

const cast = ["Marie", "Johnny", "Johnny Gray"].map((name, i) => ({ name, id: String(i) }));
const title = "Ask Johnny Gray. Johnny Gray knows.";

test("adjacent repetitions neither block a valid probe nor direct one to a namesake", () => {
  const choice = (resolve: typeof namedCast, own: string) => {
    const partners = resolve(cast)(own, title, "");
    return [partners, openingMove({ title, test: "" }, partners, "probe").tactic];
  };
  // Reproduce both failure modes without changing the registered resolver.
  assert.deepEqual(choice(namedCast, "0"), [["1", "2"], "pause"]);
  assert.deepEqual(choice(namedCast, "2"), [["1"], "probe"]);
  assert.deepEqual(choice(resolveCastNames, "0"), [["2"], "probe"]);
  assert.deepEqual(choice(resolveCastNames, "2"), [[], "pause"]);
  assert.deepEqual(choice(resolveCastNames, "1"), [["2"], "probe"]);
});

test("separate short mentions survive regardless of field or roster order", () => {
  for (const roster of [cast, cast.toReversed(), [cast[1], cast[2], cast[0]]]) {
    const named = resolveCastNames(roster);
    assert.deepEqual(named("0", title + " Ask Johnny too.", ""), ["1", "2"]);
    assert.deepEqual(named("0", "Johnny", title), ["1", "2"]);
    assert.deepEqual(named("2", title, "Call Johnny"), ["1"]);
    assert.deepEqual(named("0", "Johnny", "Gray"), ["1"]);
    assert.deepEqual(named("0", "Johnnyson Gray", ""), []);
    assert.deepEqual(named("0", "", title.repeat(3)), ["2"]);
  }
});

test("normalized, duplicate and nested full names still shield their shorter namesakes", () => {
  const roster = ["Zoë", "Li", "Zoë Li", "Zoë Li Park"].map((name, i) => ({ id: String(i), name }));
  const field = "ZOE\u0308—Ｌｉ! Zoë Li";
  assert.deepEqual(resolveCastNames(roster)("x", field, ""), ["2"]);
  assert.deepEqual(resolveCastNames(roster)("x", "Zoë Li Park. Zoë Li Park.", ""), ["3"]);
  const ambiguous = resolveCastNames([...roster, { id: "4", name: "ZOE\u0308-LI" }]);
  assert.deepEqual(ambiguous("x", field, ""), []);
  assert.deepEqual(ambiguous("x", field, "Li or Zoë"), ["0", "1"]);
  assert.deepEqual(resolveCastNames(["Will", "May", "Can", "The", "And", "Q"].map(name =>
    ({ name, id: name })))("x", "Will May and Q", "the can"), []);
});

// Synthetic in-memory inputs only. No readings, worker or database.
function day(n: number, parent: DailyResult | null, route: "off" | "legacy" | "v2", reset = false) {
  const seed: DailySeed = {
    day: n, today: "2026-01-0" + n, anchor: "2026-01-01", regions: [], exposures: [],
    routeLearning: route === "off" ? undefined : true, routeVersion: route === "legacy" ? undefined : 2,
    actors: cast.map(({ name, id }) => ({
      id, name, role: "supporting", threshold: 90, rate: 10, scored: false, views: [],
      stress: 0, restStress: 0, happiness: reset ? 1 : 0, restHappiness: 0,
      concerns: [{ id: id + "-ask", kind: "Aspiration", title, test: "", intensity: 80, fade: 0 }],
    })),
    intentPolicy: { version: 1, moves: cast.map(({ id }) => ({ actor: id, concern: id + "-ask", tactic: "probe" })) },
  };
  return rehearseDay({ project: "test", generation: "g", id: "d" + n, day: n, opening: 1,
    run_date: seed.today, parent_id: parent?.id ?? null, beat_version: 0 }, seed, { version: 0, beats: [] }, parent);
}

test("only a new opted-in v2 opening adopts the fix, including across replay and profile resets", () => {
  const check = (result: DailyResult, current: boolean) => {
    assert.equal(result.seed.castNamesVersion, current ? 2 : undefined);
    for (const n of new Set([result.seed.day, result.day])) {
      const goal = (actor: string) => result.run.steps.find(s => s.day === n && s.actor === actor)!.goal!;
      assert.deepEqual(goal("0").partners, current ? ["2"] : ["1", "2"]);
      assert.deepEqual(goal("2").partners, current ? [] : ["1"]);
    }
  };
  const fresh = day(1, null, "v2");
  check(fresh, true);
  const old = day(1, null, "legacy");
  check(old, false);
  check(day(1, null, "off"), false);
  // A pre-fix v2 history has routeVersion but no castNamesVersion.
  const earlierV2 = structuredClone(old);
  earlierV2.seed.routeVersion = 2;
  for (const reset of [false, true]) {
    check(day(2, fresh, "off", reset), true);
    check(day(2, old, "v2", reset), false);
    const replay = day(2, earlierV2, "v2", reset);
    assert.equal(replay.seed.routeVersion, 2);
    assert.equal(Boolean(replay.summary.note), reset);
    check(replay, false);
  }
});
