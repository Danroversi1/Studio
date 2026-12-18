import test from "node:test";
import assert from "node:assert/strict";
import { boundedChange, directionText, heard, proposal, viewAt } from "../../lib/characters/relationships";
const base = {
  id: "1",
  speaker: "a",
  partner: "b",
  day: 2,
  reason: "director only",
  stress_delta: 3,
  trust: 95,
  respect: 50,
  affection: 1,
  resentment: 30,
};
test("views have a direction and cannot leak backward in time", () => {
  assert.equal(viewAt([base], "b", "a", 2), undefined);
  assert.equal(viewAt([base], "a", "b", 1), undefined);
  assert.equal(viewAt([base], "a", "b", 3), base);
});
test("latest approved view wins on the same day", () => {
  const rows = [base, { ...base, id: "2" }, { ...base, day: 4, id: "3" }];
  assert.equal(viewAt(rows, "a", "b", 3)?.id, "2");
});
test("only six observable lines reach the next speaker", () => {
  const lines = Array.from({ length: 8 }, (_, i) => ({
    ...base,
    line: String(i),
    speaker: i % 2 ? "a" : "b",
    support: ["private"],
  }));
  const result = heard([...lines, { ...lines[0], speaker: "c" }], "a", "b");
  assert.equal(result.length, 6);
  assert.deepEqual(result[0], { who: "partner", line: "2" });
  assert.deepEqual(result[5], { who: "self", line: "7" });
});
test("dialogue gets subtext without the director's reason", () => {
  assert.doesNotMatch(directionText(base, "B"), /director only/);
  assert.match(directionText(base, "B"), /trust 95/);
});
test("bound the suggested change and the resulting score independently", () => {
  assert.deepEqual(proposal(base, { trust: 9, respect: -20, affection: -8, resentment: 34 }), {
    trust: 100,
    respect: 40,
    affection: 0,
    resentment: 40,
  });
  assert.throws(() => boundedChange(NaN));
});
