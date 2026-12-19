import test from "node:test";
import assert from "node:assert/strict";
import {
  classify,
  settingsError,
  withinDeadline,
  privateAngle,
  enabledExercise,
  compare,
  measure,
  watch,
  rehearsal,
  themes,
  type Topic,
  type Measured,
} from "../../lib/ticker/observatory";
import type { Contract, Stake, LinkRow } from "../../lib/ticker/market-stakes";
const through = "2027-01-02";
const m: Contract = {
  id: "a",
  adapter: "kalshi",
  ref: "ref",
  question: "Lab announces it has achieved AGI before 2028?",
  deadline: "2028-01-01",
  paused: false,
  local: true,
  film: "film",
  url: "",
};
const stake: Stake = {
  id: "s",
  character_id: "c",
  body: "Private concern",
  name: "Actor",
  weight: -90,
  day: 1,
};
const link: LinkRow = {
  id: "l",
  stake_id: "s",
  series_id: "a",
  day: 1,
  ended_day: null,
  question: m.question,
  deadline: m.deadline,
  relation: "context",
};
const desk = { markets: [m], links: [link], stakes: [stake], day: 1 };
const row = watch(desk, [], through)[0];
const leg = (topic: Topic, delta: number | null, id: string = topic): Measured => ({
  ...row,
  topic,
  id,
  delta,
  before: 50,
  after: delta == null ? undefined : 50 + delta,
});
test("separate claims, external recognition and containment from rankings", () => {
  assert.deepEqual(
    [
      m.question,
      "U.S. enacts AI safety bill before December 31, 2027?",
      "Will independent AI safety audits become U.S. law before Jan 1, 2028?",
      "AI lab announces Hodge Conjecture solution in 2026?",
      "Will CMI declare a Millennium Prize Problem solved by 2027?",
      "Will OpenAI or Anthropic announce recursive self-improvement by December 31, 2026?",
      "OpenAI reports another AI sandbox escape by December 31, 2026?",
      "Which lab has the best AI model?",
    ].map(classify),
    ["claim", "oversight", "oversight", "discovery", "review", "autonomy", "breach", "other"],
  );
});
test("active local markets only, context can identify a stake without scoring", () => {
  const markets = [m, { ...m, local: false }, { ...m, paused: true }, { ...m, deadline: "2027-01-01" }];
  const list = watch({ ...desk, markets }, [], through);
  assert.equal(list.length, 1);
  assert.equal(list[0].interests[0].relation, "context");
  for (const l of [
    { ...link, day: 2 },
    { ...link, ended_day: 1 },
    { ...link, question: "changed" },
    { ...link, deadline: "" },
  ])
    assert.equal(watch({ ...desk, links: [l] }, [], through)[0].interests.length, 0);
  assert.equal(watch({ ...desk, stakes: [] }, [], through)[0].interests.length, 0);
  assert.equal(watch({ ...desk, stakes: [{ ...stake, day: 2 }] }, [], through)[0].interests.length, 0);
});
test("UTC endpoints across year boundary, no future, invalid or adjacent substitutions", () => {
  const points = [
    ["2026-12-26", 44],
    ["2026-12-31", 12],
    ["2027-01-01", -1],
    [through, 49],
    ["2027-01-03", 80],
  ] as const;
  const [r] = watch(
    desk,
    points.map(([day, value]) => ({ day, value, series_id: m.id })),
    through,
  );
  assert.equal(r.values.length, 3);
  assert.equal(measure(r, through, 7).delta, 5);
  assert.equal(measure(r, through, 1).delta, null);
  assert.equal(
    measure({ ...r, values: [...r.values, { day: "2027-01-01", value: 49 }] }, through, 1).delta,
    0,
  );
});
test("opposite moves rank on the smaller move, preserve reverse and reject tiny legs", () => {
  const result = compare("race", [
    leg("claim", 15, "big"),
    leg("claim", -5, "falling"),
    leg("oversight", -0.9, "small"),
    leg("oversight", 4, "up"),
  ]);
  assert.equal(result.signal, 4);
  assert.equal(result.pairs[0].direction, "reverse");
  assert.equal(result.pairs.filter((p) => p.direction).length, 1);
  assert.equal(compare("evidence", [leg("discovery", 1), leg("review", -1)]).pairs[0].direction, "forward");
});
test("dual rise is a control warning only, quiet and missing stay distinct", () => {
  const control = (x: number, y: number | null) =>
    compare("control", [leg("autonomy", x), leg("breach", y)]).pairs[0];
  assert.equal(control(3, 2).direction, "forward");
  assert.equal(control(-3, -2).direction, "reverse");
  assert.equal(control(3, -2).direction, null);
  assert.equal(control(3, 0).strength, 0);
  assert.equal(control(3, null).strength, null);
  assert.equal(compare("control", [leg("breach", 3)]).pairs.length, 0);
});
test("shared questions never include private text or prices", () => {
  for (const theme of themes)
    for (const reverse of [true, false]) {
      const cue = rehearsal(theme, reverse);
      assert.ok(
        cue.length < 800 && !cue.includes(stake.body) && !cue.includes("%") && !cue.includes(m.question),
      );
    }
});
test("shared fear can drive opposing private choices without changing the shared scene", () => {
  const a = privateAngle("race", { weight: -95, body: "A competing lab wins first" });
  const b = privateAngle("race", { weight: -95, body: "AGI arrives without oversight" });
  assert.match(a, /rival/);
  assert.match(b, /stop/);
  assert.ok(!rehearsal("race", false).includes(a) && !rehearsal("race", false).includes(b));
});

test("saved topic overrides wording and explicit exclusion survives refresh", () => {
  const saved = { series_id: m.id, question: m.question, deadline: m.deadline, topic: "other" as const };
  assert.equal(watch(desk, [], through, [saved])[0].topic, "other");
  assert.equal(watch(desk, [], through, [{ ...saved, series_id: "different" }])[0].topic, "claim");
  const [assigned] = watch(desk, [], through, [{ ...saved, topic: "review" }]);
  assert.equal(assigned.topic, "review");
  assert.equal(assigned.suggested, "claim");
});
test("changed question or deadline suppresses even a valid auto suggestion until reviewed", () => {
  for (const delta of [{ question: "Original?" }, { deadline: "2029" }]) {
    const [r] = watch(desk, [], through, [
      { series_id: m.id, question: m.question, deadline: m.deadline, topic: "claim", ...delta },
    ]);
    assert.equal(r.stale, true);
    assert.equal(r.topic, "other");
  }
});

test("a saved rehearsal link cannot revive an exercise disabled for this film", () => {
  assert.equal(enabledExercise(["control"], "race"), undefined);
  assert.equal(enabledExercise(undefined, "race"), undefined);
  assert.equal(enabledExercise([], "race"), undefined);
  assert.equal(enabledExercise(["race"], ["race", "control"]), undefined);
  assert.equal(enabledExercise(["race"], "race"), "race");
});

test("market deadline comparisons use UTC days including the final day", () => {
  for (const end of ["Dec 31, 2026", "2026-12-31", "2026", "2026-12-31T23:59:59Z"]) {
    assert.ok(withinDeadline(end, "2026-12-31"));
    assert.equal(watch({ ...desk, markets: [{ ...m, deadline: end }] }, [], through).length, 0);
  }
  assert.ok(withinDeadline("2026-12-31T23:59:59-05:00", "2027-01-01"));
  assert.ok(withinDeadline("", through));
  assert.ok(!withinDeadline("unknown", through));
});
test("settings errors explain invalid topics and disabled exercises without leaking details", () => {
  assert.match(settingsError({ code: "23514", message: "internal" }), /Invalid market topic/);
  assert.match(settingsError({ code: "P0001", message: "Check exercises" }), /Enable at least one/);
  assert.match(settingsError({ code: "P0001", message: "Market changed" }), /Reload/);
  assert.doesNotMatch(settingsError({ code: "other", message: "internal" }), /internal/);
});
