import test from "node:test";
import assert from "node:assert/strict";
import { concernsAt, subtext, concernError, type Entry } from "../../lib/characters/concerns";

const root: Entry = {
  id: "a",
  root_id: "a",
  seq: 1,
  day: 2,
  action: "open",
  intensity: 40,
  kind: "Fear",
  title: "Loss of control",
  settle_when: "Private condition",
  fade: 5,
  note: "Origin",
  event_id: "event",
  event_title: "Private source",
  event_day: 1,
  stake_id: "stake",
  use_in_room: true,
  withdrawn_at: null,
  withdrawal_reason: null,
};
function change(action: Entry["action"], day: number, seq: number, intensity: number): Entry {
  return {
    ...root,
    id: String(seq),
    action,
    seq,
    day,
    intensity,
    kind: null,
    title: null,
    fade: null,
    use_in_room: false,
  };
}
test("quiet days are derived once, even on repeated reads, and zero stays open", () => {
  assert.deepEqual(concernsAt([root], 1), []);
  for (const day of [5, 5, 5]) assert.equal(concernsAt([root], day)[0].intensity, 25);
  const dormant = concernsAt([root], 20)[0];
  assert.equal(dormant.intensity, 0);
  assert.equal(dormant.resolved, false);
  assert.equal(concernsAt([{ ...root, fade: 0 }], 20)[0].intensity, 40);
});
test("same-day changes replace the level in approval order, without future evidence", () => {
  const entries = [
    change("counter", 4, 3, 35),
    root,
    change("reinforce", 4, 2, 75),
    change("resolve", 6, 4, 0),
    change("reopen", 7, 5, 50),
  ];
  assert.equal(concernsAt(entries, 3)[0].history.length, 1);
  assert.deepEqual(
    concernsAt(entries, 4)[0].history.map((e) => e.intensity),
    [40, 75, 35],
  );
  assert.equal(concernsAt(entries, 5)[0].intensity, 30);
  assert.equal(concernsAt(entries, 6)[0].resolved, true);
  assert.deepEqual(subtext(entries, 6), []);
  assert.equal(concernsAt(entries, 7)[0].resolved, false);
  assert.equal(subtext(entries, 8)[0].intensity, 45);
});
test("correction restores the prior trajectory and removal of origin hides the concern", () => {
  const withdrawn = { ...change("resolve", 3, 2, 0), withdrawn_at: "now" };
  assert.equal(concernsAt([root, withdrawn], 4)[0].intensity, 30);
  assert.deepEqual(concernsAt([{ ...root, withdrawn_at: "now" }, withdrawn], 4), []);
});
test("acting context is opt-in, dated and excludes source notes, conditions and inactive entries", () => {
  const entries = [root, { ...root, id: "b", root_id: "b", intensity: 100, use_in_room: false }];
  assert.deepEqual(subtext(entries, 1), []);
  assert.deepEqual(subtext(entries, 3), [{ kind: "Fear", subject: "Loss of control", intensity: 35 }]);
  assert.deepEqual(subtext(entries, 20), []);
});
test("acting context prioritizes the five strongest concerns", () => {
  const entries = Array.from({ length: 8 }, (_, i) => ({
    ...root,
    id: String(i),
    root_id: String(i),
    intensity: i + 1,
  }));
  assert.deepEqual(
    subtext(entries, 2).map((c) => c.intensity),
    [8, 7, 6, 5, 4],
  );
});
test("director receives actionable errors without exposing database details", () => {
  assert.match(concernError({ code: "P0001", message: "Concern changed" }), /Reload/);
  assert.match(concernError({ code: "23505", message: "private" }), /already recorded/);
  assert.doesNotMatch(concernError({ code: "unknown", message: "private" }), /private/);
});
