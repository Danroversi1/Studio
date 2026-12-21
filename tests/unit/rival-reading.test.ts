import { test } from "node:test";
import assert from "node:assert/strict";
import { pressureFixture } from "./pressure-fixture";
import { discoverMarkets, type Command } from "../../lib/rehearsal/market-discovery";
import { readRivals, capturedQuote } from "../../lib/rehearsal/rival-reading";
test("Unseen contracts move mood and urgency without per-contract approvals. One uses the reader's adverse stake", () => {
  const { input, viewer, confirmed } = pressureFixture();
  assert.equal(confirmed.length, 3);
  const mood = readRivals(input, viewer, 15);
  assert.equal(mood.stress, 2);
  assert.equal(mood.happiness, 0);
  assert.equal(mood.forecasts.length, 0);
  const later = readRivals(input, viewer, 23);
  assert.equal(later.stress, 0);
  assert.equal(later.forecasts[0].probability, 0.58);
  assert.equal(later.forecasts[0].drift, 0.09);
  assert.deepEqual(readRivals(input, viewer, 23, 1).readings, []);
  assert.equal(
    readRivals(input, { ...viewer, actor: { ...viewer.actor, stress: 65 } }, 23, 1).forecasts.length,
    1,
  );
});
test("Undo takes effect at the next recorded boundary and blocks late reach too", () => {
  const { input, viewer } = pressureFixture();
  const log = discoverMarkets(input, 23).history;
  for (const [market, observed, earlier] of [
    ["bench", 15, 14],
    ["m", 23, 19],
  ] as const) {
    const undo: Command = {
      market,
      film: input.film,
      observed,
      recorded: observed,
      type: "undo",
      entry: log.find((r) => r.market === market && r.action === "add")!.entry,
    };
    const removed = { ...input, commands: [undo] };
    assert.deepEqual(readRivals(removed, viewer, earlier), readRivals(input, viewer, earlier));
    assert.equal(readRivals(removed, viewer, observed).readings.length, 0);
    assert.ok(readRivals(input, viewer, observed).readings.length);
  }
});
test("An expired or foreign conflict, hidden objective, late quote or a changed contract cannot leak through", () => {
  const { input, viewer } = pressureFixture();
  const last = viewer.quotes.find((v) => v.day === 22)!;
  for (const change of [
    { film: "other" },
    { source: "untrusted" },
    { recorded: 23 },
    { value: 101 },
    { question: "changed" },
    { deadline: 24 },
    { kind: "capability" as const },
  ]) {
    const quotes = viewer.quotes.map((v) => (v === last ? { ...v, ...change } : v));
    assert.deepEqual(readRivals(input, { ...viewer, quotes }, 23).forecasts, []);
  }
  for (const edit of [
    { earliest: 26 },
    { latest: 24 },
    { actor: "other" },
    { stake: "other" },
    { day: 22 },
    { film: "other" },
    { product: "other" },
    { ref: "other" },
  ]) {
    assert.equal(
      readRivals(input, { ...viewer, interests: viewer.interests.map((x) => ({ ...x, ...edit })) }, 23)
        .readings.length,
      0,
    );
  }
  assert.equal(readRivals(input, { ...viewer, quotes: [...viewer.quotes, last] }, 23).readings.length, 0);
  assert.equal(readRivals(input, { ...viewer, today: "2026-07-21" }, 23).readings.length, 0);
  assert.equal(
    readRivals(input, { ...viewer, actor: { ...viewer.actor, concerns: [] } }, 23).readings.length,
    0,
  );
  assert.throws(() => readRivals(input, { ...viewer, film: "other" }, 23));
});
test("One development can occupy both routes but its mood feedback cannot be multiplied", () => {
  const { input, viewer } = pressureFixture();
  const same = { ...input.conflicts[0], kind: "concern" as const, ref: "also" };
  const withMood = { ...input, conflicts: [...input.conflicts, same, { ...same, ref: "duplicate" }] };
  const out = readRivals(
    withMood,
    {
      ...viewer,
      interests: [
        ...viewer.interests,
        ...["also", "duplicate"].map((ref) => ({ ...viewer.interests[0], ref })),
      ],
    },
    23,
  );
  assert.equal(out.stress, 1);
  assert.equal(out.forecasts.length, 1);
  assert.equal(out.readings.length, 2);
});
test("A second conflict cannot spend the same quotation twice by renaming its event", () => {
  const { input, viewer } = pressureFixture();
  const edited = { ...input, conflicts: [...input.conflicts, { ...input.conflicts[1], ref: "other" }] };
  const extra = { ...viewer.interests[1], ref: "other", event: "different" };
  assert.throws(
    () =>
      readRivals(
        edited,
        { ...viewer, actor: { ...viewer.actor, stress: 65 }, interests: [...viewer.interests, extra] },
        15,
      ),
    /Ambiguous underlying/,
  );
});
test("Preserve actual collection time when observations cross a month and timezone boundary", () => {
  const { input } = pressureFixture();
  const q = { series_id: "m", day: "2026-07-31", fetched_at: "2026-07-31T23:50:00-04:00", value: 42 };
  const capture = (r: typeof q) => capturedQuote(input.candidates[0], "2026-07-24", r);
  const { day, recorded } = capture(q);
  assert.deepEqual([day, recorded], [8, 9]);
  for (const edit of [{ series_id: "stranger" }, { fetched_at: "" }, { fetched_at: "2026-07-29T20:00:00Z" }])
    assert.throws(() => capture({ ...q, ...edit }), /capture/);
});
