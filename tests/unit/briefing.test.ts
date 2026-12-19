import test from "node:test";
import assert from "node:assert/strict";
import { briefing, type Reaction } from "../../lib/characters/briefing";
import { influenced } from "../../lib/characters/influences";
const date = "2026-11-20";
const market = {
  id: "m",
  local: true,
  paused: false,
  question: "Safety audits?",
  deadline: "2028",
  film: "film",
  ref: "audit",
  adapter: "kalshi" as const,
  url: "https://kalshi.com",
};
const prices = [
  { day: "2026-11-19", value: 49.5, series_id: "m" },
  { day: date, value: 58, series_id: "m" },
];
function row(name: string, direction: "raise" | "lower"): Reaction {
  const [signal] = influenced(
    [
      {
        id: name,
        series_id: "m",
        direction,
        day: 1,
        question: market.question,
        deadline: market.deadline,
        reason: "Outside testing",
      },
    ],
    [market],
    prices,
    date,
    1,
    [],
  );
  return {
    character: name,
    root: name,
    name,
    title: name + " concern",
    kind: "Fear",
    intensity: 50,
    through: date,
    test: "Outside review",
    signal,
  };
}
const a = row("Armand", "lower"),
  b = row("Ilya", "raise");
test("opposite audit reactions lead the brief with both concerns in the scene", () => {
  const single = row("Jacques", "raise");
  single.signal.key = "market:other:" + date;
  single.intensity = 99;
  const groups = briefing([single, b, a]);
  assert.equal(groups.length, 2);
  assert.ok(groups[0].contrast);
  assert.match(groups[0].scene, /Ilya concern/);
  assert.match(groups[0].scene, /Armand concern/);
});
test("two concerns in one character cannot create a cast contrast", () => {
  const [group] = briefing([a, { ...b, character: a.character }]);
  assert.equal(group.contrast, false);
  assert.equal(group.shared, false);
});
test("later evidence is excluded even if another character can see it", () => {
  const [group] = briefing([a, { ...b, through: "2026-11-19" }]);
  assert.deepEqual(group.reactions, [a]);
});
test("two daily closes for one contract remain separate", () => {
  assert.equal(
    briefing([a, { ...b, signal: { ...b.signal, date: "2026-11-19", key: "market:m:2026-11-19" } }]).length,
    2,
  );
});
test("same headline from different feeds is insufficient", () => {
  const news = (key: string) => ({ ...a, signal: { ...a.signal, key, suggested: undefined } });
  assert.equal(briefing([news("news:a:h"), news("news:b:h")]).length, 2);
});
test("news matches and direct evidence have no inferred direction", () => {
  const [group] = briefing([a, { ...b, signal: { ...b.signal, suggested: undefined } }]);
  assert.equal(group.contrast, false);
  assert.equal(group.shared, true);
});
test("duplicate rows are collapsed by concern and an empty day has no invented scene", () => {
  assert.equal(briefing([a, a])[0].reactions.length, 1);
  assert.deepEqual(briefing([]), []);
});
test("a contrast proposes a possibility without asserting a meeting or a change in feeling", () => {
  const [group] = briefing([a, b]);
  assert.match(group.scene, /^What if Ilya felt more urgency/);
  assert.match(group.scene, /Armand began to feel less pressure/);
  assert.doesNotMatch(group.scene, /meeting|feels less pressure/);
});
