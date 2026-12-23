import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { descriptor } from "../../scripts/intention-registration";
import { fingerprint } from "../../lib/rehearsal/emergence-opening";
import { scanIntentions } from "../../lib/rehearsal/intention-scan";
import { scoreIntentions } from "../../lib/rehearsal/intention-score";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { cells, type Input } from "../../lib/rehearsal/route-fixture";
import pin from "../../benchmarks/learning-emergence-v8.json";
import previous from "../../benchmarks/learning-emergence-v7.control.json";
import control from "../../benchmarks/learning-emergence-v8.control.json";
import paired from "../../benchmarks/learning-emergence-v8.paired.json";
import reasons from "../../benchmarks/learning-emergence-v8.reasons.json";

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

test("the frozen v7 agendas and registered scoring rules match the v8 reports", () => {
  assert.deepEqual(descriptor(),pin);
  assert.equal(pin.v7Controls,previous.controls);
  assert.equal(control.v7Controls,previous.controls);
  assert.equal(control.agendas,previous.agendas);
  assert.equal(control.controls,paired.controls);
  assert.equal(control.eligible,control.rows.some(r => r.under40 > 0));
  assert.equal(paired.digest,fingerprint(paired.cells));
  assert.deepEqual(control.rows.map(r => r.group), paired.cells.map(c => c.group));
  assert.equal(paired.n,control.datedThreads);
  assert.equal(paired.needed,Math.ceil(paired.n * 0.7));
  assert.equal(paired.passed,paired.groups.filter(g => g.pass).length);
  assert.equal(paired.pass,paired.passed >= paired.needed);
  for (const group of paired.groups) {
    const members = paired.cells.filter(c => c.group === group.group);
    assert.equal(group.calendars,members.length);
    assert.equal(group.pass, members.every(m => m.strict && m.pass));
  }
});

test("every trace matches monthly counts and separates acceptance from attendance", () => {
  assert.equal(reasons.rows.length,paired.cells.length);
  for (const [i,row] of reasons.rows.entries()) {
    assert.equal(row.calendar,i+1);
    for (const [id,a] of [[row.repairOnly,control.rows[i].repairOnly],
        [row.control,control.rows[i].activity],[row.learning,paired.cells[i].activityOn]] as const) {
      const t = reasons.traces[id-1];
      const total = (kind: string, late: boolean) =>
        t.exchanges.filter(x => x.pair === kind && (x.day > 30) === late).length;
      assert.deepEqual([total("home",false), total("home",true), total("research",false), total("research",true)],
        [a.home1, a.home2, a.research1, a.research2]);
      assert.equal(t.exchanges.length, a.openings + a.initiated);
      assert.equal(t.replies.filter(r => r.move === "accept").length,a.accepted);
      assert.equal(a.accepted + a.mutual,t.dates.length);
      assert.equal(a.datesKept + a.cancelled + a.unknown + a.pending,t.dates.length);
      assert.equal(t.dates.filter(d => d.outcome === "together").length,a.datesKept);
      assert.equal(t.intentions.filter(l => l.event === "used").length,a.used);
      assert.equal(t.intentions.filter(l => l.event === "expired").length,a.expired);
      for (const l of t.intentions) {
        assert.equal(l.through - l.formed, id === row.repairOnly ? 1 : 14);
        if (l.event === "used") assert.ok(l.day > l.formed && l.day <= l.through);
        if (l.event === "expired") assert.equal(l.day,l.through+1);
      }
    }
  }
});

test("the proven delay follows the vague reply and is distinct from a changed tactic", () => {
  for (const [i,c] of paired.cells.entries()) {
    const row = reasons.rows[i];
    const home = (index: number) => reasons.traces[index-1].exchanges.filter(x => x.pair === "home");
    const on = home(row.learning), off = home(row.control);
    assert.equal(c.delays.length,1);
    assert.deepEqual(on.slice(0,2),off.slice(0,2));
    assert.equal(c.delays[0].lessonDay,on[1].day);
    assert.equal(c.delays[0].day,off[2].day);
    assert.equal(c.delays[0].outcome,"vague");
    assert.equal(on[2].day - off[2].day,3);
    assert.equal(c.strict,false);
    assert.equal(c.pass,false);
  }
});

test("scoring refuses a closed gate, changed controls or a changed repair comparator", () => {
  const input = example();
  const original = structuredClone(input);
  const scan = scanIntentions([input,structuredClone(input)]);
  assert.deepEqual(input,original);
  assert.ok(scan.runs.every(r => !r.off.updates.length && !r.repair.updates.length));
  assert.throws(() => scoreIntentions({ ...scan,summary:{ ...scan.summary,eligible:false } }),/Closed/);
  assert.equal(scoreIntentions(scan).groups[0].calendars,2);
  for (const key of ["off","repair"] as const) {
    const changed = structuredClone(scan);
    changed.runs[0][key].log[0].through++;
    assert.throws(() => scoreIntentions(changed),/Control drift/);
  }
});

test("invalid input or overrides never print private data or partial results", () => {
  for (const args of [["score","--force"],["scan","--json"],["score","--reasons"]]) {
    const p = spawnSync(process.execPath,["--import","tsx","scripts/intention-benchmark.ts",...args],
      {input:JSON.stringify({ "private-marker":true }),encoding:"utf8"});
    assert.equal(p.status,2);
    assert.equal(p.stdout,"");
    assert.match(p.stderr,/No result/);
    assert.ok(!p.stderr.includes("private-marker"));
  }
});
