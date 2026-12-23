import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { descriptor } from "../../scripts/exploration-registration";
import v4 from "../../benchmarks/learning-emergence-v4.control.json";
import pin from "../../benchmarks/learning-emergence-v5.json";
import control from "../../benchmarks/learning-emergence-v5.control.json";
import paired from "../../benchmarks/learning-emergence-v5.paired.json";
import records from "../../benchmarks/learning-emergence-v5.proposals.json";
import { validateRecords } from "../../lib/rehearsal/exploration-sources";
import { playExploration } from "../../lib/rehearsal/exploration-play";
import { scanExploration } from "../../lib/rehearsal/exploration-scan";
import { scoreExploration } from "../../lib/rehearsal/exploration-score";
import { fingerprint } from "../../lib/rehearsal/emergence-opening";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { keyOf } from "../../lib/rehearsal/route-experience";
import { cells, type Input } from "../../lib/rehearsal/route-fixture";

function sample(): Input {
  const seed = learningFixture(calendars[0]);
  seed.exposures = [];
  seed.directorBeats = [];
  seed.actors = seed.actors.slice(0,3);
  const [lou,,ari] = seed.actors;
  ari.concerns.length = 1;
  lou.concerns.push({ ...ari.concerns[0], id: "mine", intensity: 65 });
  seed.relationships!.frames[0].policy.hub.knowledge = "knows";
  return { seed, delay: cells[0], objectives: [["safety","independent"],["mine","date"],
    ["time","date"],["method","method"]] };
}

test("v5 binds both exploration sources, the v4 control, and the public results", () => {
  assert.deepEqual(descriptor(), pin);
  assert.equal(pin.proposals, fingerprint(records));
  assert.equal(pin.v4Controls, v4.controls);
  assert.equal(control.v4Controls, v4.controls);
  assert.equal(control.controls, paired.controls);
  assert.equal(paired.digest, fingerprint(paired.cells));
  assert.deepEqual(control.rows.map(r => r.group), paired.cells.map(c => c.group));
  assert.equal(control.datedThreads, paired.n);
  assert.equal(paired.needed, Math.ceil(0.7 * paired.n));
  assert.equal(paired.passed, paired.groups.filter(g => g.pass).length);
  assert.equal(paired.pass, paired.passed >= paired.needed);
});

test("a reading must be complete, unique, in standing and bound to its return slot", () => {
  for (const change of [
    { nextMove: "decide" }, { nextMove: "plan" }, { rule: 0 }, { evidence: ["aim"] },
  ]) {
    const bad = structuredClone(records);
    Object.assign(bad[0].reading, change);
    assert.throws(() => validateRecords(bad), /Invalid reading/);
  }
  assert.throws(() => validateRecords(records.slice(1)), /Incomplete/);
  assert.throws(() => validateRecords([...records, records[0]]), /Invalid reading slot/);
  assert.throws(() => validateRecords(records.map(r => ({ ...r, offset: 3 }))), /Invalid reading slot/);
});

test("no scoring after a closed gate, changed controls or missing duplicate", () => {
  const x = sample();
  const inputs = [x, structuredClone(x), { ...x, delay: cells[1] }];
  const before = structuredClone(inputs);
  assert.throws(() => scanExploration(inputs, "wrong"), /v4 control drift/);
  const scan = scanExploration(inputs);
  assert.ok(scan.runs.every(r => !r.off.updates.length));
  const score = scoreExploration(scan);
  assert.deepEqual(inputs, before);
  assert.equal(score.n, 2);
  assert.deepEqual(score.groups.map(g => [g.calendars, g.split]), [[2, false], [1, false]]);
  const { summary } = scan;
  const rows = summary.rows.map(r => ({ ...r, under40: 0 }));
  assert.throws(() => scoreExploration({ ...scan, summary: { ...summary, rows } }), /Closed control/);
  assert.throws(() => scoreExploration({ ...scan, runs: scan.runs.slice(1) }), /Closed control/);
  scan.runs[0].off.choices[0].trial = true;
  assert.throws(() => scoreExploration(scan), /Control drift/);
});

test("a lesson can resolve a tie and persist without winning twice or passing the evening test", () => {
  const scan = scanExploration([sample()]);
  const [{ w, off }] = scan.runs;
  const [result] = scoreExploration(scan).cells;
  assert.deepEqual(result.differences.map(d => [d.day, d.from, d.to, d.tiedControl]),
    [[4, "test", "ask", true], [8, "test", "ask", false]]);
  assert.equal(result.traces.length, 1);
  assert.equal(result.traces[0].receiptDay, 2);
  assert.equal(result.tie, true);
  assert.equal(result.strict, false);
  assert.equal(result.pass, false);
  const on = playExploration(w, true);
  const pick = on.choices.find(c => c.act.day === 4 && c.act.role === "responder" && c.act.kind === "research")!;
  const credit = on.updates.find(u => u.day === 2 && u.source === pick.evidence[0].source)!;
  assert.equal(credit.outcome, "renewed");
  assert.ok(credit.delta < 0);
  for (const replay of [{ ignoreAt: keyOf(pick.act) }, { omit: keyOf(credit.source) }]) {
    const arm = playExploration(w, true, replay);
    const restored = arm.choices.find(c => keyOf(c.act) === keyOf(pick.act))!;
    assert.deepEqual(restored.act, off.choices.find(c => keyOf(c.act) === keyOf(pick.act))!.act);
    assert.deepEqual(pick.evidence, restored.evidence);
    assert.deepEqual(arm.acts.filter(a => a.day < 4), on.acts.filter(a => a.day < 4));
  }
});

test("v5 CLI fails closed on invalid input or an attempted gate override without echoing input", () => {
  const marker = "private-marker";
  for (const args of [["score", "--force"], ["scan", "--json"], ["score", "--json"]]) {
    const proc = spawnSync(process.execPath, ["--import", "tsx", "scripts/exploration-benchmark.ts", ...args],
      { input: JSON.stringify({ marker }), encoding: "utf8" });
    assert.equal(proc.status, 2);
    assert.equal(proc.stdout, "");
    assert.match(proc.stderr, /No result/);
    assert.ok(!proc.stderr.includes(marker));
  }
});
