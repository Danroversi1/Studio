import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { descriptor } from "../../scripts/initiative-registration";
import { fingerprint } from "../../lib/rehearsal/emergence-opening";
import { scanInitiative } from "../../lib/rehearsal/initiative-scan";
import { scoreInitiative } from "../../lib/rehearsal/initiative-score";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { cells, type Input } from "../../lib/rehearsal/route-fixture";
import pin from "../../benchmarks/learning-emergence-v7.json";
import previous from "../../benchmarks/learning-emergence-v6.control.json";
import control from "../../benchmarks/learning-emergence-v7.control.json";
import paired from "../../benchmarks/learning-emergence-v7.paired.json";
import reasons from "../../benchmarks/learning-emergence-v7.reasons.json";

function example(): Input {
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

test("the registered policies, unchanged agendas and public v7 results agree", () => {
  assert.deepEqual(descriptor(), pin);
  assert.equal(pin.parent.length,64);
  assert.equal(pin.v6Controls,previous.controls);
  assert.equal(pin.agendas,previous.agendas);
  assert.equal(control.agendas,previous.agendas);
  assert.equal(pin.personalDeadlines,0);
  assert.equal(control.controls,paired.controls);
  assert.equal(paired.digest,fingerprint(paired.cells));
  assert.deepEqual(paired.cells.map(c => c.group),control.rows.map(r => r.group));
  assert.equal(paired.n,control.datedThreads);
  assert.equal(paired.needed,Math.ceil(0.7*paired.n));
  assert.equal(paired.passed,paired.groups.filter(g => g.pass).length);
  assert.equal(paired.pass,paired.passed >= paired.needed);
});

test("pair counts and the anonymous decision log reconcile for every timing variant", () => {
  assert.equal(reasons.arm, "learning");
  assert.equal(reasons.rows.length,paired.cells.length);
  for (const [i,cell] of paired.cells.entries()) {
    const { activityOn: a } = cell;
    const row = reasons.rows[i];
    assert.equal(row.calendar,i+1);
    const starts = row.decisions.filter(d => d.decision === "reached");
    assert.equal(starts.length,a.initiated);
    assert.equal(new Set(starts.map(s => [s.day,s.pair].join("/"))).size,starts.length);
    assert.equal(a.research1 + a.research2 + a.home1 + a.home2,a.openings + a.initiated);
    assert.equal(a.research2,starts.filter(d => d.pair === "research" && d.day > 30).length);
    assert.equal(a.home2,starts.filter(d => d.pair === "home" && d.day > 30).length);
    assert.equal(a.avoidedDays,row.decisions.filter(d => d.decision === "avoided").length);
    assert.ok(row.decisions.every(d => Object.keys(d).sort().join() === "caller,day,decision,pair,reason"));
  }
});

test("duplicate calendars do not multiply votes and a changed control or closed gate prevents scoring", () => {
  const input = example();
  const original = structuredClone(input);
  const scan = scanInitiative([input,structuredClone(input)]);
  assert.deepEqual(input,original);
  assert.equal(scan.summary.datedThreads,1);
  assert.ok(scan.runs.every(r => !r.off.updates.length));
  assert.equal(scoreInitiative(scan).groups[0].calendars,2);
  const summary = { ...scan.summary, eligible:false };
  assert.throws(() => scoreInitiative({ ...scan,summary }),/Closed control gate/);
  const { off } = scan.runs[0];
  off.decisions[0].reading.net++;
  assert.throws(() => scoreInitiative(scan),/Control drift/);
});

test("the CLI blocks overrides and refuses to log private input even in reasons mode", () => {
  const marker = "private-marker";
  for (const args of [["score","--force"],["scan","--json"],["score","--reasons"]]) {
    const p = spawnSync(process.execPath, ["--import","tsx","scripts/initiative-benchmark.ts",...args],
      { input: JSON.stringify({marker}), encoding: "utf8" });
    assert.equal(p.status,2);
    assert.equal(p.stdout,"");
    assert.match(p.stderr,/No result/);
    assert.ok(!p.stderr.includes(marker));
  }
});

test("the descriptive follow-up refuses unrelated inputs without disclosing them", () => {
  const marker = "private-marker";
  const p = spawnSync(process.execPath, ["--import","tsx","scripts/initiative-followups.ts"],
    { input: JSON.stringify({marker}), encoding: "utf8" });
  assert.equal(p.status,2);
  assert.equal(p.stdout,"");
  assert.match(p.stderr,/No diagnostics/);
  assert.ok(!p.stderr.includes(marker));
});
