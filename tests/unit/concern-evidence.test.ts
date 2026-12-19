import test from "node:test";
import assert from "node:assert/strict";
import { checkedEvidence, unused, movements, reports } from "../../lib/characters/concern-evidence";
import { sharedThrough } from "../../lib/characters/world-cues";
import type { BubbleEntry } from "../../lib/bubbles/select";
import type { Entry } from "../../lib/characters/concerns";
const through = "2026-12-10",
  yesterday = "2026-12-09",
  tomorrow = "2026-12-11";
const item: BubbleEntry = {
  title: "Safety audit delayed",
  source: "Wire",
  source_id: "a",
  item_id: "b",
  published_at: yesterday,
  retrieved_at: through,
  url: "https://example.org/test",
  key: "b:1",
  version: 1,
  matched: [],
  propose: false,
};
const news = (items: BubbleEntry[], day = through) =>
  reports([{ items, run_date: day }], through, "Independent safety", "Audit before 2030");
test("routine cutoff caps advance access and respects protagonist lag", () => {
  assert.equal(sharedThrough(through, 1, "protagonist", "protagonist"), yesterday);
  assert.equal(sharedThrough(through, 1, "antagonist", "antagonist"), through);
});
test("news requires an eligible snapshot, publication and retrieval", () => {
  assert.equal(news([item], tomorrow).length, 0);
  assert.equal(news([item], "2026-12-03").length, 0);
  assert.equal(
    news([
      { ...item, published_at: tomorrow },
      { ...item, retrieved_at: tomorrow },
    ]).length,
    0,
  );
  assert.equal(news([{ ...item, published_at: null }])[0].date, through);
});
test("specific matches explain overlap, suppress duplicate headlines and exclude unsafe links", () => {
  const found = news([
    { ...item, url: "javascript:alert(1)" },
    { ...item, item_id: "d", title: "Safety AUDIT delayed!" },
  ]);
  assert.equal(found.length, 1);
  assert.equal(found[0].url, "");
  assert.match(found[0].reason, /safety, audit/);
  assert.equal(news([{ ...item, title: "Safety delayed" }]).length, 0);
});
const market = {
  id: "m",
  local: true,
  paused: false,
  adapter: "kalshi" as const,
  question: "Trial?",
  deadline: "Dec 11, 2026",
  url: "https://example.org",
  film: "film",
  ref: "trial",
};
const link = {
  id: "l",
  day: 1,
  ended_day: null,
  series_id: "m",
  stake_id: "s",
  relation: "no" as const,
  question: market.question,
  deadline: market.deadline,
};
const desk = {
  day: 2,
  markets: [market],
  links: [link],
  stakes: [{ id: "s", name: "A", character_id: "a", body: "No trial", weight: 50, day: 1 }],
};
const prices = [
  { series_id: "m", day: yesterday, value: 30 },
  { series_id: "m", day: through, value: 50 },
];
const moves = (d: Parameters<typeof movements>[0] = desk, p = prices) => movements(d, p, through, "a", "s");
test("No inverts the stake direction and Yes preserves it", () => {
  assert.match(moves()[0].reason, /No .*fell/);
  assert.match(moves({ ...desk, links: [{ ...link, relation: "yes" }] })[0].reason, /Yes .*rose/);
});
test("requires two consecutive valid prices and a change", () => {
  for (const value of [30, 101, -1, NaN])
    assert.equal(moves(desk, [prices[0], { ...prices[1], value }]).length, 0);
  assert.equal(moves(desk, [prices[1]]).length, 0);
  assert.equal(moves(desk, [{ ...prices[0], day: "2026-12-07" }, prices[1]]).length, 0);
});
test("foreign, expired, paused, context, ended and changed links are excluded", () => {
  for (const patch of [{ local: false }, { paused: true }, { question: "Changed" }])
    assert.deepEqual(moves({ ...desk, markets: [{ ...market, ...patch }] }), []);
  for (const patch of [{ relation: "context" as const }, { day: 3 }, { ended_day: 2 }, { stake_id: "other" }])
    assert.deepEqual(moves({ ...desk, links: [{ ...link, ...patch }] }), []);
  const deadline = "Dec 9, 2026";
  assert.deepEqual(
    moves({ ...desk, markets: [{ ...market, deadline }], links: [{ ...link, deadline }] }),
    [],
  );
  assert.deepEqual(movements(desk, prices, through, "other", "s"), []);
});
test("a stale price or altered source cannot be approved", () => {
  const snapshot = JSON.stringify(moves()[0]);
  assert.equal(
    checkedEvidence(moves(desk, [prices[0], { ...prices[1], value: 51 }]), snapshot, "Reason"),
    null,
  );
  assert.equal(checkedEvidence(moves(), snapshot.replace("Trial?", "Changed"), "Reason"), null);
  assert.equal(checkedEvidence(moves(), snapshot, "   "), null);
  assert.match(checkedEvidence(moves(), snapshot, "Reason")!, /linked to NO .*Trial\? — Reason/);
});
test("approved notes suppress repeat items, syndicated headlines and market dates per concern", () => {
  const signals = [...news([item]), ...moves()];
  const history = signals.map(
    (s) => ({ note: checkedEvidence(signals, JSON.stringify(s), "Why")! }) as Entry,
  );
  assert.deepEqual(unused({ history }, signals), []);
  assert.deepEqual(unused({ history }, news([{ ...item, item_id: "x" }])), []);
  assert.deepEqual(unused({ history }, news([{ ...item, title: "Safety audit fails" }])), []);
  assert.equal(unused({ history: [] }, signals).length, 2);
});
