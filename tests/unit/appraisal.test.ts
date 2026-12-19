import test from "node:test";
import assert from "node:assert/strict";
import { reaction, groupsFor, reading } from "../../lib/ticker/appraisal";
import type { Contract, Stake, LinkRow } from "../../lib/ticker/market-stakes";
const yes = { relation: "yes", weight: -80 } as const;
test("fear, relief and inverted settlement", () => {
  assert.deepEqual(reaction(25, [yes]), { stress: 4, happiness: 0 });
  assert.deepEqual(reaction(-25, [yes]), { stress: 0, happiness: 4 });
  assert.deepEqual(reaction(25, [{ ...yes, relation: "no" }]), reaction(-25, [yes]));
});
test("independent maxima preserve ambivalence and bound duplicates", () => {
  assert.deepEqual(reaction(100, [yes, yes, { ...yes, weight: 20 }]), { stress: 10, happiness: 4 });
  assert.deepEqual(reaction(25, [yes, yes]), reaction(25, [yes]));
  assert.deepEqual(reaction(25, [{ ...yes, weight: 0 }]), { stress: 0, happiness: 0 });
  assert.throws(() => reaction(101, [yes]));
  assert.throws(() => reaction(25, [{ ...yes, weight: NaN }]));
});
test("only the exact two dates count, flat differs from unavailable", () => {
  const day = "2026-01-01",
    prior = { day: "2025-12-31", value: 50 };
  const points = [prior, { day: "2026-01-02", value: 99 }];
  assert.equal(reading(points, day, [yes]), null);
  assert.equal(reading([...points, { day, value: -1 }], day, [yes]), null);
  assert.equal(reading([...points, { day, value: 50 }], day, [yes])?.delta, 0);
  assert.equal(reading([...points, { day, value: 75 }], day, [yes])?.stress, 4);
});
const market: Contract = {
  id: "m",
  adapter: "kalshi",
  ref: "r",
  question: "Future?",
  deadline: "",
  url: "",
  film: "film",
  local: true,
  paused: false,
};
const stake: Stake = { id: "s", character_id: "a", name: "A", body: "Future", weight: -80, day: 1 };
const link: LinkRow = {
  id: "l",
  series_id: "m",
  stake_id: "s",
  question: "Future?",
  deadline: "",
  relation: "yes",
  day: 1,
  ended_day: null,
};
const roles = new Map([
  ["a", "protagonist"],
  ["b", "antagonist"],
] as const);
const anchor = "2026-01-01";
test("each character has a separate cutoff and group for the same market", () => {
  const groups = groupsFor(
    {
      day: 2,
      markets: [market],
      stakes: [stake, { ...stake, id: "t", character_id: "b" }],
      links: [link, { ...link, stake_id: "t" }],
    },
    roles,
    anchor,
  );
  assert.deepEqual(
    groups.map((g) => [g.character, g.through]),
    [
      ["a", anchor],
      ["b", "2026-01-02"],
    ],
  );
});
test("no context, stale, paused, cross-film, future, withdrawn, ended or untracked scores", () => {
  const run = (l: Partial<LinkRow>, m: Partial<Contract> = {}, stakes = [stake]) =>
    groupsFor({ day: 2, markets: [{ ...market, ...m }], stakes, links: [{ ...link, ...l }] }, roles, anchor);
  for (const change of [
    { relation: "context" },
    { day: 3 },
    { ended_day: 2 },
    { deadline: "changed" },
    { question: "Other?" },
  ] as const)
    assert.equal(run(change).length, 0);
  assert.equal(run({}, { paused: true }).length, 0);
  assert.equal(run({}, { local: false }).length, 0);
  assert.equal(run({}, {}, []).length, 0);
  assert.equal(run({}, {}, [{ ...stake, character_id: "unknown" }]).length, 0);
});
