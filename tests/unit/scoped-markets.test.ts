import assert from "node:assert/strict";
import test from "node:test";
import type { Command, Discovery } from "../../lib/rehearsal/market-discovery";
import { scopedMarkets, readScopedRivals } from "../../lib/rehearsal/scoped-markets";
import { pressureFixture } from "./pressure-fixture";

const { input, viewer } = pressureFixture();
const base = input.conflicts[0];
const add = scopedMarkets(input, 8).history[0];
const next = { ...base, ref: "other-review", observed: 16, recorded: 16 };
const subject = (observed: number, market = "m") => ({
  film: input.film,
  market,
  observed,
  recorded: observed,
});
const undo = (day: number, entry = add.entry): Command => ({ ...subject(day), type: "undo", entry });
const affected: Discovery = { ...input, conflicts: [...input.conflicts, next] };
const removed: Discovery = { ...affected, commands: [undo(13)] };

test("Undo preserves the old record and stops the original conflict. New business earns a fresh automatic slot", () => {
  const out = scopedMarkets(removed, 23);
  assert.deepEqual(out.days.slice(0, 12), scopedMarkets(input, 12).days);
  assert.equal(out.refusals.length, 0);
  assert.equal(out.days[12].context.includes("m"), false);
  const retirement = out.history.find((h) => h.undoOf === add.entry)!;
  assert.equal(retirement.day, 13);
  assert.match(retirement.reason, /Earlier days and their mood changes stay unchanged/);
  const returned = out.history.find((h) => h.market === "m" && h.action === "add" && h.day === 16)!;
  assert.notEqual(returned.entry, add.entry);
  assert.deepEqual(returned.conflicts, [next.ref]);
  assert.match(returned.reason, /New conflict after undo.*other-review/);
  assert.deepEqual(
    out.days[22].links.map((l) => l.ref),
    [next.ref],
  );
  assert.equal(readScopedRivals(removed, viewer, 9).forecasts.length, 1);
  assert.equal(readScopedRivals(removed, viewer, 23).forecasts.length, 0);
  const reader = { ...viewer, interests: [...viewer.interests, { ...viewer.interests[0], ref: next.ref }] };
  const heard = readScopedRivals(removed, reader, 23);
  assert.equal(heard.forecasts.length, 1);
  assert.equal(heard.readings[0].ref, next.ref);
  assert.equal(heard.readings[0].entry, returned.entry);
  assert.equal(heard.forecasts[0].probability, 0.58);
  for (let i = 1; i <= 23; i++) {
    const before = scopedMarkets(removed, i);
    assert.deepEqual(before.days, out.days.slice(0, i));
    assert.deepEqual(
      before.history,
      out.history.filter((h) => h.day <= i),
    );
  }
});
test("A later capture takes effect only on arrival. Reopening either served conflict does not revive the subscription", () => {
  const also = { ...base, kind: "concern" as const, ref: "second", observed: 7, recorded: 7 };
  const caseFile: Discovery = {
    ...input,
    conflicts: [
      ...input.conflicts,
      also,
      ...[base, also].flatMap((c) => [
        { ...c, open: false, observed: 17, recorded: 17 },
        { ...c, observed: 18, recorded: 18 },
      ]),
    ],
    commands: [{ ...undo(9), recorded: 15 }],
  };
  const out = scopedMarkets(caseFile, 23);
  assert.deepEqual(out.history.find((h) => h.undoOf === add.entry)?.conflicts, ["next-window", "second"]);
  assert.equal(out.days[13].links.filter((l) => l.market === "m").length, 2);
  assert.ok(out.days.slice(14).every((d) => !d.context.includes("m")));
  assert.equal(readScopedRivals(caseFile, viewer, 14).forecasts.length, 1);
  assert.equal(readScopedRivals(caseFile, viewer, 23).forecasts.length, 0);
});
test("Mood is already felt. Later refusal or retirement never erases it", () => {
  const log = scopedMarkets(input, 15);
  const bench = log.history.find((h) => h.market === "bench")!;
  const back = { ...input, commands: [{ ...undo(15, bench.entry), market: "bench" }] };
  assert.equal(readScopedRivals(input, viewer, 15).stress, 2);
  assert.equal(readScopedRivals(back, viewer, 15).stress, 0);
  const late = { ...back, commands: [{ ...undo(16, bench.entry), market: "bench" }] };
  assert.equal(scopedMarkets(late, 22).refusals.length, 1);
  assert.equal(readScopedRivals(late, viewer, 15).stress, 2);
});
test("Never use is a separate exclusion. Explicit auto or pin can restore eligibility", () => {
  const command: Command = { ...subject(13), type: "remove" };
  const blocked = scopedMarkets({ ...affected, commands: [command] }, 23);
  assert.ok(blocked.days.slice(12).every((d) => !d.context.includes("m")));
  assert.match(blocked.history.find((h) => h.day === 13)!.reason, /Never use/);
  for (const type of ["pin", "auto"] as const) {
    const lifted = scopedMarkets({ ...affected, commands: [command, { ...subject(20), type }] }, 23);
    assert.equal(lifted.days[18].context.includes("m"), false);
    assert.deepEqual(lifted.days[19].links.map((x) => x.ref).sort(), [base.ref, next.ref].sort());
  }
});
test("Forged entries, pin races, changed terms and replayed undos leave other markets running", () => {
  const second = scopedMarkets(removed, 17).history.find(
    (h) => h.day === 16 && h.market === "m" && h.action === "add",
  )!;
  for (const c of [
    { ...input, commands: [undo(6, "forged")] },
    { ...input, commands: [undo(5)] },
    { ...input, commands: [{ ...subject(8), type: "pin" as const }, undo(9)] },
    { ...input, commands: [{ ...subject(8), type: "remove" as const }, undo(9)] },
    {
      ...input,
      candidates: [...input.candidates, { ...input.candidates[0], ...subject(8), question: "Reworded" }],
      commands: [undo(9)],
    },
    { ...input, commands: [undo(6), undo(9)] },
    { ...removed, commands: [undo(13), undo(18)] },
    { ...removed, commands: [undo(13), undo(18, second.entry), undo(19, second.entry)] },
  ]) {
    const result = scopedMarkets(c, 23);
    assert.equal(result.refusals.length, 1);
    assert.ok(result.refusals[0].reason);
    assert.equal(readScopedRivals(c, viewer, 15).stress, 2);
  }
  assert.deepEqual(
    scopedMarkets({ ...input, commands: [{ ...undo(9), film: "other" }] }, 23),
    scopedMarkets(input, 23),
  );
});
test("A scoped exclusion cannot silence a sibling contract or bypass routine limits", () => {
  const same = Array.from({ length: 15 }, (_, i) => ({ ...input.candidates[0], market: "x" + i }));
  const crowded = { ...input, candidates: [input.candidates[0], ...same] };
  const id = scopedMarkets(crowded, 12).history[0].entry;
  const result = scopedMarkets({ ...crowded, commands: [undo(13, id)] }, 23);
  assert.ok(result.days.every((d) => d.active.length <= 12 && d.routine <= 2));
  assert.ok(result.days[15].links.length > 0);
  assert.ok(result.days.slice(12).every((d) => !d.context.includes("m")));
  assert.ok(result.days[15].links.every((l) => l.ref === base.ref && l.product === base.product));
});
test("A stale pin recorded after undo cannot revive old conflicts or prevent undoing a genuinely new addition", () => {
  const late: Command = { ...subject(10), recorded: 20, type: "pin" };
  const result = scopedMarkets({ ...removed, commands: [late, undo(13)] }, 21);
  assert.deepEqual(result.days, scopedMarkets(removed, 21).days);
  const fresh = result.history.find((h) => h.day === 16 && h.market === "m" && h.action === "add")!;
  const again = scopedMarkets({ ...removed, commands: [late, undo(13), undo(21, fresh.entry)] }, 22);
  assert.equal(again.refusals.length, 0);
  assert.equal(again.days[21].context.includes("m"), false);
});
test("Manual removal or resolution on the day of undo wins without aborting an unrelated mood shift", () => {
  const exclusion: Command = { ...subject(13), type: "remove" };
  const resolved = { ...input.candidates[0], ...subject(13), resolved: true };
  for (const c of [
    { ...affected, commands: [undo(13), exclusion] },
    { ...affected, candidates: [...affected.candidates, resolved], commands: [undo(13)] },
  ]) {
    const result = scopedMarkets(c, 23);
    assert.equal(result.refusals.length, 1);
    assert.equal(result.history.filter((h) => h.undoOf).length, 0);
    assert.ok(result.days.slice(12).every((d) => !d.context.includes("m")));
    assert.equal(readScopedRivals(c, viewer, 15).stress, 2);
  }
});
test("A delayed undo cannot silently exclude conflicts the director never saw", () => {
  const out = scopedMarkets({ ...affected, commands: [{ ...undo(13), recorded: 18 }] }, 23);
  assert.match(out.refusals[0].reason, /new conflict/i);
  assert.deepEqual(out.days, scopedMarkets(affected, 23).days);
});
