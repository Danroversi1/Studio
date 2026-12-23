import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import pin from "../../benchmarks/learning-emergence-v6.json";
import control from "../../benchmarks/learning-emergence-v6.control.json";
import pairs from "../../benchmarks/learning-emergence-v6.paired.json";
import previousControl from "../../benchmarks/learning-emergence-v5.control.json";
import previousPairs from "../../benchmarks/learning-emergence-v5.paired.json";
import { descriptor } from "../../scripts/horizon-registration";
import { fingerprint } from "../../lib/rehearsal/emergence-opening";
import { scanHorizon } from "../../lib/rehearsal/horizon-scan";
import { scoreHorizon } from "../../lib/rehearsal/horizon-pairs";
import { days, verifyPrefix } from "../../lib/rehearsal/horizon-world";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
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

test("the registered horizon preserves the previous action and scoring rules", () => {
  assert.deepEqual(descriptor(), pin);
  assert.equal(days, 60);
  assert.equal(days, pin.days);
  assert.equal(pin.v5Controls, previousControl.controls);
  assert.equal(pin.v5Paired, previousPairs.digest);
  assert.equal(control.agendas, pairs.agendas);
  assert.equal(pairs.digest, fingerprint(pairs.cells));
  assert.equal(pairs.controls, control.controls);
  assert.deepEqual(pairs.cells, previousPairs.cells);
  assert.deepEqual(pairs.groups, previousPairs.groups);
  assert.equal(pairs.needed, Math.ceil(0.7 * control.datedThreads));
  assert.equal(pairs.pass, pairs.passed >= pairs.needed);
  assert.equal(control.calendarsChecked.length, 8);
  assert.equal(pairs.secondHalf.length, 8);
  for (const [i,row] of control.calendarsChecked.entries()) {
    assert.equal(row.lastDay, days);
    assert.equal(row.actorDays, 3 * days);
    assert.equal(row.lateInputs, 0);
    assert.equal(row.lateWindows, 0);
    assert.equal(row.lateResearch + row.lateHome, 0);
    assert.equal(row.scoredThread.acts + pairs.secondHalf[i].acts, 0);
  }
});

test("each agenda advances continuously without duplicating the opening or input feed", () => {
  const x = sample();
  const inputs = [x, structuredClone(x), { ...x, delay: cells[1] }];
  const before = structuredClone(inputs);
  const scan = scanHorizon(inputs);
  const paired = scoreHorizon(scan);
  assert.deepEqual(inputs, before);
  assert.deepEqual(paired.groups.map(g => g.calendars), [2,1]);
  for (const { w, v5, off, agenda } of scan.runs) {
    assert.equal(agenda.actorDays, 180);
    assert.equal(agenda.lateInputs, 0);
    assert.equal(agenda.lateWindows, 0);
    assert.deepEqual(w.openings, v5.w.openings);
    assert.deepEqual(w.steps.slice(0,90), v5.w.steps);
    assert.deepEqual(off, v5.off);
    for (const a of w.seed.actors) assert.deepEqual(w.steps.filter(s => s.actor === a.id).map(s => s.day),
      Array.from({ length: 60 }, (_, i) => i + 1));
  }
});

test("a different baseline, mutated first month, changed later agenda or closed gate blocks scoring", () => {
  assert.throws(() => scanHorizon([sample()], { v4Controls: "", v5Controls: "wrong" }), /v5 control drift/);
  const scan = scanHorizon([sample()]);
  const { w, off, v5 } = scan.runs[0];
  const changed = structuredClone(off);
  changed.choices[0].cold = !changed.choices[0].cold;
  assert.throws(() => verifyPrefix(changed, v5.off), /prefix drift/);
  const summary = { ...scan.summary, eligible: false };
  assert.throws(() => scoreHorizon({ ...scan, summary }), /Closed control gate/);
  w.steps.at(-1)!.stress++;
  assert.throws(() => scoreHorizon(scan), /Agenda drift/);
});

test("a CLI override or invalid opening cannot yield a verdict or echo the input", () => {
  const marker = "unpublished-opening-marker";
  for (const args of [["score","--days","61"], ["scan","--json"], ["score","--json"]]) {
    const p = spawnSync(process.execPath, ["--import","tsx","scripts/horizon-benchmark.ts",...args],
      { input: JSON.stringify({ marker }), encoding: "utf8" });
    assert.equal(p.status, 2);
    assert.equal(p.stdout, "");
    assert.match(p.stderr, /No result/);
    assert.ok(!p.stderr.includes(marker));
  }
});
