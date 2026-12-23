import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { descriptor } from "../../scripts/evening-registration";
import { fingerprint } from "../../lib/rehearsal/emergence-opening";
import { scanCommitments } from "../../lib/rehearsal/evening-scan";
import { scoreCommitments } from "../../lib/rehearsal/evening-score";
import { calendars, learningFixture } from "../../lib/rehearsal/learning-fixture";
import { cells, type Input } from "../../lib/rehearsal/route-fixture";
import pin from "../../benchmarks/learning-emergence-v9.json";
import previous from "../../benchmarks/learning-emergence-v8.control.json";
import control from "../../benchmarks/learning-emergence-v9.control.json";
import paired from "../../benchmarks/learning-emergence-v9.paired.json";
import reasons from "../../benchmarks/learning-emergence-v9.reasons.json";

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

test("the registration precedes unchanged agendas, coverage and grouped votes", () => {
  assert.deepEqual(descriptor(),pin);
  assert.equal(pin.v8Controls,previous.controls);
  assert.equal(control.v8Controls,previous.controls);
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
    assert.equal(group.pass,members.every(m => m.strict && m.pass));
  }
});

test("the public trace accounts for every booking, delivery and observed outcome without extra meetings", () => {
  assert.equal(reasons.rows.length,paired.cells.length);
  for (const [i,row] of reasons.rows.entries()) {
    assert.equal(row.calendar,i+1);
    for (const [id,a] of [[row.control,control.rows[i].activity],[row.learning,paired.cells[i].activityOn]] as const) {
      const trace = reasons.traces[id-1];
      const total = (kind: string, late: boolean) =>
        trace.exchanges.filter(x => x.pair === kind && (x.day > 30) === late).length;
      assert.deepEqual([total("home",false),total("home",true),total("research",false),total("research",true)],
        [a.home1,a.home2,a.research1,a.research2]);
      assert.equal(trace.exchanges.length,a.openings + a.initiated);
      assert.equal(trace.dates.length,a.accepted + a.mutual);
      assert.equal(trace.dates.length,a.datesKept + a.cancelled + a.unknown + a.pending);
      assert.equal(trace.dates.filter(d => d.moved).length,a.moved);
      assert.equal(trace.dates.filter(d => d.outcome === "broken").length,a.cancelled);
      assert.equal(trace.evidence.length,2*(a.datesKept+a.cancelled));
      for (const date of trace.dates) {
        assert.equal(date.original,date.booked+1);
        assert.equal(date.due,date.original + Number(date.moved));
        if (date.moved) {
          const [offer,reply] = date.attempts[0].notices;
          assert.equal(offer.act,"proposed");
          assert.ok(offer.reason);
          assert.equal(reply.act,"agreed");
          assert.equal(offer.to,reply.from);
          assert.ok("next" in offer && "next" in reply);
          assert.equal(offer.next,date.due);
          assert.equal(reply.next,date.due);
        }
        for (const e of trace.evidence.filter(e => e.booked === date.booked)) {
          assert.equal(e.day,date.due);
          assert.equal(e.outcome,date.outcome);
          const notices = date.attempts.at(-1)!.notices;
          assert.ok(notices.some(n => n.day === e.day && (n.to === e.observer || n.from === e.observer) &&
            n.act === (e.outcome === "broken" ? "cancelled" : "arrived")));
        }
      }
    }
  }
});

test("a changed delivery or a closed gate cannot enter scoring and duplicate histories vote once", () => {
  const input = example();
  const original = structuredClone(input);
  const scan = scanCommitments([input,structuredClone(input)]);
  assert.deepEqual(input,original);
  assert.ok(scan.runs.every(r => !r.off.updates.length));
  assert.throws(() => scoreCommitments({ ...scan,summary:{ ...scan.summary,eligible:false } }),/Closed/);
  assert.equal(scoreCommitments(scan).groups[0].calendars,2);
  const first = scan.runs[0].off.evenings[0];
  assert.ok(first.notices.length);
  first.notices[0].day++;
  assert.throws(() => scoreCommitments(scan),/Control drift/);
});

test("bad openings and scoring overrides fail closed without any private output", () => {
  for (const args of [["benchmark","score","--force"],["benchmark","scan","--json"],
      ["benchmark","score","--reasons"],["coverage"],["fingerprint"]]) {
    const [name,...rest] = args;
    const p = spawnSync(process.execPath,["--import","tsx","scripts/evening-" + name + ".ts",...rest],
      {input:JSON.stringify({ "private-marker":true }),encoding:"utf8"});
    assert.equal(p.status,2);
    assert.equal(p.stdout,"");
    assert.ok(!p.stderr.includes("private-marker"));
  }
});
