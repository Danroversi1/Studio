import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fingerprint, protocol, type Opening } from "../../lib/rehearsal/emergence-opening";
import { cells, delayedReports, fixture, registration, routeInputs, type Input } from "../../lib/rehearsal/route-fixture";
import type { Cue, Exposure, Seed } from "../../lib/rehearsal/types";
import { sourceFingerprint } from "../../scripts/route-registration";
import opening from "../../benchmarks/learning-emergence-v1.json";
import pin from "../../benchmarks/learning-emergence-v2.json";

const report: Cue = { type: "Report", date: "2026-01-01", id: "paper:2", subject: "paper",
  title: "Comparison", concern: "method", reason: "Published", effect: "uncertain", stress: 0, happiness: 0 };
const inquiry = { id: "other:1", date: report.date, title: "Preprint", question: "Replicated?",
  reason: "Question only", concern: report.concern };
function row(actor: string, day: number, ...cues: Cue[]): Exposure {
  return { actor, day, through: "2026-01-" + String(day).padStart(2, "0"), coverage: true, surveys: [], cues };
}
function seed(...exposures: Exposure[]): Seed {
  return { day: 1, anchor: report.date, today: "2026-01-30", actors: [], regions: [], exposures };
}

test("a report and investigation move once to the same reader without replacing destination data", () => {
  const market: Cue = { ...report, type: "Market", id: "market", recorded: "2026-01-02", movement: 3 };
  const next = { ...report, id: "paper:3", date: "2026-01-02" };
  const other = { ...report, id: "unrelated:1" };
  const input = seed({ ...row("A", 2, market, next), coverage: false }, row("B", 2),
    { ...row("A", 1, report), investigations: [inquiry] }, row("A", 3), row("B", 1, other));
  const original = structuredClone(input);
  const delayed = delayedReports(input);
  assert.deepEqual(input, original);
  assert.deepEqual(delayed, seed({ ...row("A", 2, market, report), coverage: false, investigations: [inquiry] },
    row("B", 2, other), row("A", 1), row("A", 3, next), row("B", 1)));
});

test("unavailable versions cannot become timely by delaying them, and day 30 has no spillover", () => {
  for (const through of [null, "2026-01-01", "2026-01-31"]) {
    const date = "2026-01-02";
    const input = seed({ ...row("A", 1, { ...report, date }), through, investigations: [{ ...inquiry, date }] },
      row("A", 2), row("A", 30, report));
    const shifted = delayedReports(input);
    assert.equal(shifted.exposures.length, 3);
    assert.deepEqual(shifted.exposures.flatMap(e => [...e.cues, ...(e.investigations ?? [])]), []);
  }
  assert.throws(() => delayedReports(seed(row("A", 2), row("A", 2, report))), /Duplicate exposure/);
});

test("the registered v2 fingerprint binds the original opening, source and all eight timing cells", () => {
  const { sha256, ...manifest } = pin;
  assert.equal(sha256, "9df719a00f017d55d86438986f7af5ec1322673c862374bf921d8b54ce070306");
  assert.equal(fingerprint(manifest), sha256);
  assert.equal(manifest.fixture, fixture);
  assert.equal(manifest.opening, opening.sha256);
  assert.equal(manifest.source, sourceFingerprint());
  assert.deepEqual(cells.map(c => [c.report, c.research, c.home].join("")),
    ["000", "001", "010", "011", "100", "101", "110", "111"]);
  assert.deepEqual(manifest.calendars.map(({ sha256: _, ...delay }) => delay), cells);
  assert.equal(new Set(manifest.calendars.map(c => c.sha256)).size, 8);
});

test("source drift, calendar reordering and a changed aim invalidate the experiment", () => {
  const sample: Opening = { protocol, source: "synthetic", facts: [], revisions: [], draws: [],
    objectives: [["method", "method"]], seed: seed(row("A", 1, report), row("A", 2)) };
  assert.throws(() => routeInputs(sample), /changed Emergence opening/);
  const inputs: Input[] = cells.map(delay => ({ delay, objectives: sample.objectives,
    seed: delay.report ? delayedReports(sample.seed) : sample.seed }));
  const before = registration(inputs, "source");
  assert.notEqual(registration(inputs, "drift").sha256, before.sha256);
  assert.notEqual(registration([...inputs].reverse(), "source").sha256, before.sha256);
  inputs[0] = { ...inputs[0], objectives: [["method", "date"]] };
  const after = registration(inputs, "source");
  assert.notEqual(before.sha256, after.sha256);
  assert.notEqual(before.calendars[0].sha256, after.calendars[0].sha256);
  assert.deepEqual(before.calendars.slice(1), after.calendars.slice(1));
});

test("all route commands reject malformed or unregistered inputs without echoing them", () => {
  const bad = JSON.stringify({ protocol, text: "PRIVATE_TEST_MARKER" });
  for (const [file, ...args] of [["route-fingerprint"], ["route-replies"], ["route-benchmark", "scan", "--json"],
    ["route-benchmark", "score"], ["route-benchmark", "score", "--force"], ["route-benchmark", "all"]]) {
    const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/" + file + ".ts", ...args],
      { input: args[0] === "scan" ? bad.slice(0, -1) : bad, encoding: "utf8", timeout: 20000 });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /PRIVATE_TEST_MARKER/);
  }
});
