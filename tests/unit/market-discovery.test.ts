import assert from "node:assert/strict";
import test from "node:test";
import {
  discoverMarkets,
  type Discovery,
  type Candidate,
  type Conflict,
  type Command,
} from "../../lib/rehearsal/market-discovery";

const at = (observed: number, recorded = observed) => ({ film: "f", observed, recorded });
const subject = { topic: "audit", product: "release-v2" };
const candidate: Candidate = {
  ...at(1),
  ...subject,
  market: "a",
  kind: "release-date",
  question: "Will the pilot reach customers?",
  source: "venue",
  deadline: 20,
};
const conflict: Conflict = { ...at(1), ...subject, kind: "rival", ref: "r", open: true };
const base: Discovery = {
  film: "f",
  sources: ["venue", "other"],
  candidates: [candidate],
  conflicts: [conflict],
};
const stop = (day: number): Conflict => ({ ...conflict, ...at(day), open: false });
const undo = (entry: string, day: number, recorded = day): Command => ({
  ...at(day, recorded),
  market: "a",
  type: "undo",
  entry,
});
const entry = discoverMarkets(base, 1).history[0].entry;

test("An approved scope admits an unseen ID through structured keys. Two live conflicts route it independently", () => {
  const capability: Candidate = {
    ...candidate,
    market: "b",
    kind: "capability",
    question: "Did the trial pass?",
  };
  const out = discoverMarkets(
    {
      ...base,
      candidates: [
        candidate,
        capability,
        { ...candidate, market: "wrong", product: "release-v1" },
        { ...candidate, market: "wrong-topic", topic: "audit2" },
        { ...candidate, market: "foreign", film: "elsewhere" },
        { ...candidate, market: "unknown", source: "unlisted" },
      ],
      conflicts: [
        conflict,
        { ...conflict, ...at(2), ref: "c", kind: "concern" },
        stop(3),
        { ...conflict, ref: "foreign", film: "elsewhere", kind: "pending-release", product: "release-v1" },
      ],
    },
    3,
  );
  assert.deepEqual(out.days[0].context, ["a", "b"]);
  assert.deepEqual(
    out.days.map((d) => d.links.filter((l) => l.market === "b").map((l) => l.effect)),
    [["pressure"], ["mood", "pressure"], ["mood"]],
  );
  assert.deepEqual(out.history[0].conflicts, ["r"]);
  assert.equal(out.history[0].entry, entry);
  assert.equal(out.days[0].links[0].entry, entry);
  assert.ok(out.history[0].reason.includes("venue release-date matched audit / release-v2"));
  assert.deepEqual(discoverMarkets({ ...base, sources: [] }, 2).history, []);
});

test("Late captures respect both clocks, newer closure wins, prefixes replay exactly", () => {
  const candidates = [
    { ...candidate, ...at(1, 3) },
    { ...candidate, ...at(7, 5), resolved: true },
  ];
  const conflicts: Conflict[] = [
    { ...conflict, ...at(4, 2) },
    stop(5),
    { ...conflict, ...at(2, 6) },
    { ...conflict, ...at(6), kind: "pending-release" },
  ];
  const input = { ...base, candidates, conflicts };
  const out = discoverMarkets(input, 8);
  assert.deepEqual(
    out.days.map((d) => d.links.length),
    [0, 0, 0, 1, 0, 1, 0, 0],
  );
  assert.deepEqual(
    discoverMarkets(
      { ...input, candidates: [...candidates].reverse(), conflicts: [...conflicts].reverse() },
      8,
    ),
    out,
  );
  for (let i = 1; i <= 8; i++) {
    const prefix = discoverMarkets(input, i);
    assert.deepEqual(prefix.days, out.days.slice(0, i));
    assert.deepEqual(
      prefix.history,
      out.history.filter((h) => h.day <= i),
    );
  }
});

test("A trusted change of source, identity or terms blocks even a pin and returning wording needs review", () => {
  for (const delta of [
    { source: "other" },
    { topic: "new" },
    { product: "release-v3" },
    { deadline: 22 },
    { question: "Amended?" },
    { kind: "capability" as const },
  ]) {
    const input: Discovery = {
      ...base,
      candidates: [candidate, { ...candidate, ...at(2), ...delta }, { ...candidate, ...at(3) }],
      commands: [{ ...at(1), type: "pin", market: "a" }],
    };
    const { days } = discoverMarkets(input, 3);
    assert.deepEqual(
      days.map((d) => d.links.length),
      [1, 0, 0],
    );
    assert.deepEqual(days[2].review, ["a"]);
  }
  const ignored = discoverMarkets(
    { ...base, candidates: [candidate, { ...candidate, ...at(2), source: "unlisted", resolved: true }] },
    3,
  );
  assert.deepEqual(ignored, discoverMarkets(base, 3));
});

test("Undo retires only the active automatic entry from receipt onward. Exclusion survives new conflicts until a director instruction", () => {
  const input: Discovery = {
    ...base,
    conflicts: [conflict, stop(5), { ...conflict, ...at(6) }],
    commands: [undo(entry, 2, 4), { ...at(7), market: "a", type: "auto" }],
  };
  const { days, history } = discoverMarkets(input, 8);
  assert.deepEqual(
    days.map((d) => d.links.length),
    [1, 1, 1, 0, 0, 0, 1, 1],
  );
  assert.deepEqual(days.slice(0, 3), discoverMarkets(base, 3).days);
  assert.equal(history[1].action, "retire");
  assert.equal(history[1].undoOf, entry);
  assert.equal(history[1].day, 4);
  assert.notEqual(history[2].entry, entry);
  assert.equal(days[7].links[0].entry, history[2].entry);
});

test("Undo refuses forged, same-day, stale, replayed, replaced and director-protected additions", () => {
  assert.throws(
    () =>
      discoverMarkets(
        { ...base, conflicts: [{ ...conflict, kind: "concern" }], commands: [undo(entry, 2)] },
        2,
      ),
    /Stale market undo/,
  );
  for (const commands of [
    [undo("forged", 2)],
    [undo(entry, 1)],
    [undo(entry, 2), undo(entry, 4)],
    [{ ...at(2), market: "a", type: "pin" as const }, undo(entry, 4)],
    [{ ...at(2), market: "a", type: "remove" as const }, undo(entry, 4)],
  ])
    assert.throws(() => discoverMarkets({ ...base, commands }, 4), /Stale market undo/);
  assert.throws(
    () =>
      discoverMarkets(
        { ...base, conflicts: [conflict, stop(2), { ...conflict, ...at(3) }], commands: [undo(entry, 4)] },
        4,
      ),
    /Stale market undo/,
  );
  assert.throws(
    () =>
      discoverMarkets(
        { ...base, candidates: [{ ...candidate, source: "other" }], commands: [undo(entry, 3)] },
        4,
      ),
    /Stale market undo/,
  );
});

test("Discovery retains caps, routine churn, unrelated pins, conflict retirement, expiration and terminal resolution", () => {
  const candidates: Candidate[] = Array.from({ length: 16 }, (_, i) => ({
    ...candidate,
    market: String(i),
    deadline: 8,
  }));
  candidates.push({ ...candidate, market: "p", product: "unrelated", deadline: 9 });
  const { days } = discoverMarkets(
    {
      ...base,
      candidates,
      conflicts: [conflict, stop(7)],
      commands: [{ ...at(6), type: "pin", market: "p" }],
    },
    9,
  );
  assert.deepEqual(
    days.map((d) => d.active.length),
    [2, 4, 6, 8, 10, 12, 10, 8, 1],
  );
  assert.ok(days.every((d) => d.routine <= 2));
  assert.equal(days[5].links.length, 11);
  assert.equal(days[6].links.length, 0);
  assert.deepEqual(days[8].context, ["p"]);
});

test("An unrelated listing does not stop discovery, while a contract leaving scope is retired", () => {
  const other = { ...candidate, market: "outside", kind: "sport" as Candidate["kind"] };
  const changed = { ...candidate, ...at(3), kind: other.kind };
  const outcome = discoverMarkets({ ...base, candidates: [candidate, other, changed] }, 4);
  assert.deepEqual(
    outcome.days.map((d) => d.active),
    [["a"], ["a"], [], []],
  );
});
