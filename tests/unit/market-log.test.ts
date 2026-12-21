import assert from "node:assert/strict";
import test from "node:test";
import { marketLog, type ConflictName } from "../../lib/rehearsal/market-log";
import type { Discovery } from "../../lib/rehearsal/market-discovery";
import { scopedMarkets } from "../../lib/rehearsal/scoped-markets";
import { pressureFixture } from "./pressure-fixture";

const { input } = pressureFixture();
const { film } = input;
const base = input.conflicts[0];
const date = (day: number) => ({ film, observed: day, recorded: day });
const names: ConflictName[] = [
  { ...date(5), ref: base.ref, name: "Next release window" },
  { ...date(8), ref: "check", name: "Readiness check" },
  { ...date(20), ref: "schedule", name: "Weekly schedule" },
];
const entry = scopedMarkets(input, 5).history[0].entry;
const tape: Discovery = {
  ...input,
  conflicts: [
    ...input.conflicts,
    { ...base, ...date(8), ref: "check" },
    { ...base, ...date(12), ref: "check", open: false },
    { ...base, ...date(20), ref: "schedule" },
  ],
  commands: [{ ...date(18), market: "m", type: "undo", entry }],
};

test("Log names every served conflict, including a closed one, and distinguishes the new reason for return", () => {
  const rows = marketLog(tape, 23, names);
  assert.deepEqual(
    rows.map((r) => r.entry),
    scopedMarkets(tape, 23).history.map((r) => r.entry),
  );
  const stopped = rows.find((r) => r.day === 18)!;
  assert.deepEqual(stopped.conflicts, ["Readiness check", "Next release window"]);
  assert.match(stopped.message, /Readiness check, Next release window.*from today.*Earlier days/);
  const back = rows.find((r) => r.day === 20)!;
  assert.deepEqual(back.conflicts, ["Weekly schedule"]);
  assert.match(
    back.message,
    /returned for Weekly schedule.*Day 18 undo.*Readiness check, Next release window/,
  );
});

test("Other films, titles received later and future conflicts cannot rewrite earlier log lines", () => {
  const allNames = [
    ...names,
    { ...names[0], ...date(11), recorded: 19, name: "New title" },
    { ...names[0], ...date(12), film: "foreign", name: "Secret" },
  ];
  const rows = marketLog(tape, 23, allNames);
  assert.deepEqual(rows, marketLog(tape, 23, names));
  for (const d of [5, 12, 18, 19, 20])
    assert.deepEqual(
      marketLog(tape, d, allNames),
      rows.filter((r) => r.day <= d),
    );
});

test("A director reset never claims the old undo still applies. Never use prevents re-entry", () => {
  for (const type of ["pin", "auto"] as const) {
    const commands = [...tape.commands!, { ...date(19), market: "m", type }];
    const rows = marketLog({ ...tape, commands }, 23, names);
    assert.doesNotMatch(rows.find((r) => r.day === 19)!.message, /still applies|returned/);
  }
  const rows = marketLog({ ...tape, commands: [{ ...date(18), market: "m", type: "remove" }] }, 23, names);
  assert.match(rows.at(-1)!.message, /Never use/);
  assert.equal(rows.at(-1)!.day, 18);
});
