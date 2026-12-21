import assert from "node:assert/strict";
import test from "node:test";
import { MAX_PLAYBACK_BYTES, parseTrialPlayback } from "../../lib/rehearsal/trial-playback";

const actors = [{ id: "a" }, { id: "b" }];
const line = { day: 1, actor: "a", title: "The offer", text: "Could someone check?" };
const end = { ...line, day: 50, actor: "b", title: "The reply", text: "Yes.", reason: "Time allowed." };
const primary = { kind: "primary", title: "Opening", summary: "A check began.", lines: [line, end] };
const sample = {
  format: "studio-playback-v1",
  project: "film",
  days: 50,
  title: "Study",
  stories: [primary, ...["control", "sensitivity", "illustrative"].map(kind => ({ ...primary, kind }))],
  metrics: [{ label: "Reviewed", value: 23 }, { label: "Applied", value: 0 }],
};
const parse = (v: unknown) => parseTrialPlayback(JSON.stringify(v), "film", actors);
const reject = (patch: Record<string, unknown>) => assert.throws(() => parse({ ...sample, ...patch }));

test("Local playback keeps the primary, controls and examples separate, including day 50", () => {
  assert.deepEqual(parse(sample), sample);
  assert.deepEqual(parse({ ...sample, stories: [{ ...primary, lines: [line, end, end] }] })
    .stories[0].lines.map(l => l.day), [1, 50, 50]);
  reject({ stories: [] });
  reject({ stories: [{ ...primary, kind: "control" }] });
  reject({ stories: [primary, primary] });
  reject({ stories: [primary, { ...primary, kind: "official" }] });
  reject({ stories: [{ ...primary, lines: [] }] });
  reject({ days: 51 });
  reject({ format: "another-format" });
});

test("Explicit mismatches always fail. A projectless export needs two distinct current cast IDs", () => {
  const single = { ...sample, stories: [{ ...primary, lines: [line, line] }] };
  assert.equal(parse(single).stories.length, 1);
  assert.throws(() => parse({ ...single, project: undefined }));
  assert.equal(parse({ ...sample, project: undefined }).project, undefined);
  reject({ project: "other-film" });
  reject({ project: null });
  for (const project of ["film", undefined])
    reject({ project, stories: [primary, { ...primary, kind: "control", lines: [{ ...end, actor: "absent" }] }] });
});

test("Input is bounded by bytes before parsing. No parser error reflects private text", () => {
  assert.throws(() => parseTrialPlayback("private contents", "film", actors), /^Error: Choose a valid JSON/);
  const raw = JSON.stringify(sample);
  assert.throws(() => parseTrialPlayback(raw.padEnd(MAX_PLAYBACK_BYTES + 1), "film", actors));
  const multibyte = raw.replace("Study", "Étude").padEnd(MAX_PLAYBACK_BYTES);
  assert.throws(() => parseTrialPlayback(multibyte, "film", actors));
  assert.equal(parseTrialPlayback(raw.padEnd(MAX_PLAYBACK_BYTES), "film", actors).title, "Study");
  reject({ title: "x".repeat(121) });
  reject({ stories: [primary, ...Array(24).fill(sample.stories[1])] });
  reject({ stories: [{ ...primary, lines: Array(501).fill(line) }] });
  reject({ metrics: Array(25).fill(sample.metrics[0]) });
});

test("Reject unordered or fabricated days, hidden settings, active markup and unsupported metrics", () => {
  for (const day of [0, -1, 51, 2.5, null, "2"])
    reject({ stories: [{ ...primary, lines: [{ ...line, day }] }] });
  reject({ stories: [{ ...primary, lines: [end, line] }] });
  reject({ profiles: {} });
  reject({ stories: [{ ...primary, priors: {} }] });
  for (const patch of [
    { actor: "" }, { title: " " }, { text: "<img src=x>" }, { reason: "hidden\u202e" },
    { text: "x".repeat(801) }, { reason: null }, { policy: {} }, { constructor: "x" },
  ]) reject({ stories: [{ ...primary, lines: [{ ...line, ...patch }] }] });
  for (const value of ["4", -1, 0.5, null, Number.MAX_SAFE_INTEGER + 1])
    reject({ metrics: [{ label: "Seen", value }] });
  assert.throws(() => parseTrialPlayback(JSON.stringify(sample).replace('{"format"', '{"__proto__":{},"format"'),
    "film", actors));
});

test("A 30-day rehearsal preserves its own cutoff in every path", () => {
  const short = { ...primary, lines: [line, { ...end, day: 30 }] };
  const file = { ...sample, days: 30, stories: [short] };
  assert.deepEqual(parse(file), file);
  for (const days of [29, 31, 49, "30"]) reject({ ...file, days });
  reject({ days: 30 });
  reject({ ...file, stories: [short, { ...short, kind: "control", lines: [{ ...end, day: 31 }] }] });
});
