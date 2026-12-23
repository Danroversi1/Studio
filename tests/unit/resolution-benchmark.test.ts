import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { descriptor } from "../../scripts/resolution-registration";
import { fingerprint } from "../../lib/rehearsal/emergence-opening";
import { scanResolution } from "../../lib/rehearsal/resolution-scan";
import { scoreResolution } from "../../lib/rehearsal/resolution-score";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { cells, type Input } from "../../lib/rehearsal/route-fixture";
import pin from "../../benchmarks/learning-emergence-v11.json";
import previous from "../../benchmarks/learning-emergence-v10.control.json";
import baseline from "../../benchmarks/learning-emergence-v10.paired.json";
import control from "../../benchmarks/learning-emergence-v11.control.json";
import paired from "../../benchmarks/learning-emergence-v11.paired.json";
import reasons from "../../benchmarks/learning-emergence-v11.reasons.json";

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

test("the pinned control runs all four conditions separately with no pooled votes", () => {
  assert.deepEqual(descriptor(),pin);
  assert.equal(pin.v10Controls,previous.controls);
  assert.equal(pin.agendas,previous.agendas);
  assert.equal(paired.primary,"seeded");
  for (const output of [control,paired]) assert.deepEqual(output.results.map(s => s.condition),pin.conditions);
  for (const [i,result] of paired.results.entries()) {
    const scan = control.results[i];
    assert.equal(scan.v10Controls,pin.v10Controls);
    assert.equal(scan.parentAgendas,pin.agendas);
    assert.equal(scan.controls,result.controls);
    assert.equal(scan.eligible,scan.rows.some(r => r.under40 > 0));
    assert.equal(result.digest,fingerprint(result.cells));
    assert.equal(result.n,scan.datedThreads);
    assert.equal(result.needed,Math.ceil(result.n*0.7));
    assert.equal(result.passed,result.groups.filter(g => g.pass).length);
    for (const group of result.groups) {
      const members = result.cells.filter(c => c.group === group.group);
      assert.equal(group.calendars,members.length);
      assert.equal(group.pass,members.every(c => c.strict && c.pass));
    }
    assert.equal(result.pass,false);
    assert.equal(result.n,8);
  }
});

test("the comparison changes only receipt and closure, silence reproduces every v10 cell", () => {
  const [seeded,conclusive,partial,quiet] = control.results;
  assert.notEqual(partial.agendas,quiet.agendas);
  type Lab = { report:number; filed:number; receipt?:number; firstEligibleDay?:number;
    closed?:number; outcome:string };
  for (const i of conclusive.rows.keys()) {
    const [a,b,c,d]: Lab[] = [seeded,conclusive,partial,quiet].map(s => s.rows[i].lab);
    assert.deepEqual(a,b);
    assert.equal(a.outcome,"different");
    assert.equal(a.filed >= a.report,true);
    assert.equal(a.receipt!,a.filed+5);
    assert.equal(a.firstEligibleDay!,a.receipt!+1);
    assert.equal(c.filed,a.filed);
    assert.equal(d.filed,a.filed);
    assert.equal(c.receipt,a.receipt);
    assert.equal(c.closed,undefined);
    assert.equal(c.outcome,"inconclusive");
    assert.equal(d.receipt,undefined);
    assert.equal(d.outcome,"no reply");
  }
  const [real,usable,incomplete,none] = paired.results;
  assert.deepEqual(real.cells,usable.cells);
  assert.deepEqual(incomplete.cells,none.cells);
  assert.deepEqual(none.cells.map(({ replay:_,...cell }) => cell),baseline.cells);
});

test("only two calendars can test a post-result appointment with an active lesson", () => {
  const [seeded,,partial,quiet] = paired.results;
  const early = seeded.cells.filter(c => c.replay.after.finding === "protected without cost");
  assert.equal(early.length,2);
  for (const [i,cell] of seeded.cells.entries()) {
    const row = reasons.rows.find(r => r.condition === "seeded" && r.calendar === i+1)!;
    const on = reasons.traces[row.learning-1];
    const r = cell.replay;
    const a = r.after;
    assert.equal(r.homeGoal,r.daysAfter);
    assert.equal(r.daysAfter,60-row.lab.closed!);
    assert.equal(cell.timing.length,1);
    assert.equal(cell.pass,false);
    if (a.finding === "protected without cost") {
      assert.ok(a.actual && a.without && a.removed && a.evidence);
      assert.equal(a.actual.move,"protect");
      assert.equal(a.actual.outcome,"together");
      assert.deepEqual(a.actual,a.without);
      assert.deepEqual(a.removed,[{ receipt:r.firstCost,decision:a.actual }]);
      assert.deepEqual(a.evidence,[r.firstCost]);
      assert.equal(a.firstAttendanceWithout,r.firstAttendance);
      assert.equal(r.withoutFirst!.firstAttendance,r.firstAttendance);
      const calls = on.exchanges.filter(e => e.pair === "home");
      assert.deepEqual(calls.map(c => c.caller),["visitor","hub","visitor"]);
      assert.deepEqual([calls[1].first,calls[1].second],["plan","ask"]);
      assert.equal(calls[1].day,r.firstCost);
      assert.ok(row.lab.closed! < calls[1].day && calls[1].day < a.day!);
      assert.equal(cell.protection.length,0);
    } else {
      assert.equal(a.finding,"no later booking");
      assert.ok(r.firstAttendance < row.lab.closed!);
      assert.equal(cell.protection.length,1);
      assert.ok(r.withoutFirst!.firstAttendance > row.lab.closed!);
    }
    for (const comparison of [partial,quiet]) {
      const { replay,protection } = comparison.cells[i];
      assert.equal(replay.after.finding,"still open");
      assert.equal(protection.length,1);
      assert.equal(replay.withoutFirst!.firstAttendance-replay.firstAttendance,16);
      assert.equal(replay.withoutFirst!.dates[3].outcome,"broken");
    }
  }
});

test("every public trace reconciles to its own decisions and deliveries", () => {
  assert.equal(reasons.rows.length,32);
  for (const row of reasons.rows) {
    const scan = control.results.find(s => s.condition === row.condition)!.rows[row.calendar-1];
    const score = paired.results.find(s => s.condition === row.condition)!.cells[row.calendar-1];
    assert.deepEqual(row.lab,scan.lab);
    for (const [id,activity] of [[row.control,scan.activity],[row.learning,score.activityOn]] as const) {
      const trace = reasons.traces[id-1];
      const total = (kind:string,late:boolean) => trace.exchanges.filter(e =>
        e.pair === kind && (e.day>30) === late).length;
      assert.deepEqual([total("home",false),total("home",true),total("research",false),total("research",true)],
        [activity.home1,activity.home2,activity.research1,activity.research2]);
      assert.equal(trace.dates.filter(d => d.outcome === "together").length,activity.datesKept);
      assert.equal(trace.dates.filter(d => d.outcome === "broken").length,activity.cancelled);
      assert.ok(trace.exchanges.some(e => e.day === row.lab.filed && e.pair === "research" && e.second === "test"));
      if (row.lab.closed) assert.ok(!trace.exchanges.some(e => e.pair === "research" && e.day > row.lab.closed!));
    }
  }
});

test("unfiled synthetic histories stay unchanged, duplicate votes and control drift are guarded", () => {
  const input = example(), copy = structuredClone(input);
  const scans = scanResolution([input,structuredClone(input)]);
  assert.deepEqual(input,copy);
  for (const scan of scans) {
    assert.ok(scan.runs.every(r => !r.off.updates.length && !r.w.study.filed));
    assert.equal(scan.summary.datedThreads,1);
    assert.throws(() => scoreResolution({ ...scan,summary:{...scan.summary,eligible:false} }),/Closed/);
    assert.equal(scoreResolution(scan).groups[0].calendars,2);
    scan.runs[0].w.study.condition = scan.summary.condition === "seeded" ? "no-reply" : "seeded";
    assert.throws(() => scoreResolution(scan),/drift/);
  }
});

test("a malformed opening or a forced outcome fails without exposing input", () => {
  for (const [script,...args] of [["benchmark","score","--force"],["benchmark","scan","--json"],
    ["benchmark","score","--reasons"],["fingerprint"]]) {
    const p = spawnSync(process.execPath,["--import","tsx","scripts/resolution-"+script+".ts",...args],
      {input:JSON.stringify({"private-marker":true}),encoding:"utf8"});
    assert.equal(p.status,2);
    assert.equal(p.stdout,"");
    assert.ok(!p.stderr.includes("private-marker"));
  }
});
