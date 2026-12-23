import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fingerprint, protocol, prepareOpening, verifyOpening, type Opening } from "../../lib/rehearsal/emergence-opening";
import { coverage, scanOpening } from "../../lib/rehearsal/emergence-scan";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import pin from "../../benchmarks/learning-emergence-v1.json";
import report from "../../benchmarks/learning-emergence-v1.control.json";

test("coverage is cumulative, strictly positive and must fit both rankings", () => {
  const points = [0, 0.01, 0.25, 0.40, 0.6, 0.7].map(raw => ({ raw, effective: raw }));
  points.push({ raw: -0.1, effective: 0.05 }, { raw: 0.02, effective: 0.30 }, { raw: 0.3, effective: 0 });
  assert.deepEqual(coverage(points), { total: 9, ties: 2, conflicts: 1, under25: 1, under40: 3, under60: 4 });
  assert.throws(() => coverage([{ raw: NaN, effective: 0 }]));
});

test("the committed fingerprint binds ordered inputs, aim labels, approvals and draw keys", () => {
  assert.equal(pin.protocol, protocol);
  assert.equal(pin.sha256, "f17ef165cc9a77ca0e950b23044b64a1cc981495f8b2e6ba4ae937224eb5e2fe");
  assert.equal(report.fingerprint, pin.sha256);
  assert.equal(report.mode, "control-only");
  assert.equal(report.calendars, 10);
  assert.equal(report.eligible, Boolean(report.exchange.under40 || report.initiative.under40));
  assert.equal(fingerprint({ a: 1, b: 2 }), fingerprint({ b: 2, a: 1 }));
  const seed = learningFixture(calendars[0]);
  const testInput: Opening = { protocol, source: "synthetic", revisions: [], facts: [],
    objectives: [["time","date"]], seed, draws: [...calendars] };
  const original = fingerprint(testInput);
  const worlds = verifyOpening(testInput, original);
  assert.deepEqual(worlds.map(w => w.anchor), calendars);
  for (const w of worlds) assert.deepEqual({ ...w, anchor: seed.anchor }, seed);
  assert.throws(() => scanOpening(testInput)); // Test fingerprints cannot authorize a control.
  assert.throws(() => prepareOpening(JSON.stringify({ unsupported: true })));
  for (const tamper of [
    (o: Opening) => o.draws.reverse(),
    (o: Opening) => o.seed.actors[0].stress++,
    (o: Opening) => o.seed.exposures.pop(),
    (o: Opening) => o.objectives.pop(),
    (o: Opening) => o.facts.push(["changed"]),
    (o: Opening) => o.revisions.push([3]),
  ]) {
    const copy = structuredClone(testInput);
    tamper(copy);
    assert.throws(() => verifyOpening(copy, original));
  }
});

test("the scanner rejects raw drift, private data and alternate modes without echoing input", () => {
  const bad = JSON.stringify({ protocol, secret: "SENSITIVE_EXAMPLE" });
  for (const args of [[], ["--json"], ["--learn"], ["--only=best"]]) {
    const result = spawnSync(process.execPath, ["--import","tsx","scripts/emergence-scan.ts",...args],
      { input: bad, encoding: "utf8", timeout: 20000 });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /SENSITIVE_EXAMPLE/);
  }
  const scan = readFileSync("lib/rehearsal/emergence-scan.ts", "utf8");
  assert.doesNotMatch(scan, /measureGoals|goalBenchmark\(|enact\(|\.judge\(/);
  assert.match(scan, /worlds\.map\(scanGoalControl\)/);
  const exportQuery = readFileSync("scripts/emergence-opening.sql","utf8").replace(/^--.*/gm, "");
  assert.doesNotMatch(exportQuery, /\b(insert|delete|update|alter|grant|revoke|rehearsal_runs)\b/i);
  for (const view of ["approved_relationship_frames", "approved_character_rules"])
    assert.ok(exportQuery.includes("public." + view));
});
