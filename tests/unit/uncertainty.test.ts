import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { draft, fields, read, release, trace, type Setup } from "../../lib/rehearsal/uncertainty";
import { runStudy } from "../../lib/rehearsal/uncertainty-score";
import pin from "../../benchmarks/learning-emergence-v12.json";

const setup: Setup = {
  open: {
    charter:{company:"fiction", executive:"E", science:"A", safety:"B", reports:[
      {person:"A",manager:"E"},{person:"B",manager:"E"}],approve:"E",stop:"B",exception:"E"},
    gate:{company:"fiction",file:"check",day:4,deadline:5,ready:{file:"check",by:"A",day:3},
      slip:{file:"check",by:"A",day:3,received:4,recipient:"E",lostDays:1,threatens:true}},
    balance:{runwayDays:40,reputation:45},
    aims:{competition:80,control:80,service:90,evidence:70,prior:{escalate:.13,verify:.14,confront:.22}},
  },
  reader:{id:"E",stress:30,threshold:90,restStress:20,happiness:0,restHappiness:0},
  world:{confirmed:[{event:"item",lab:"fixture",product:"v0",region:"EU",date:"2026-01-02",day:2,relevance:1}],
    forecasts:[],asOf:"2026-01-02",lastOwnRelease:null},
};
const free = {cost:0,audience:.5,urgent:true,peer:true};

test("only delivered fields become knowledge, and no copy certifies live coverage", () => {
  assert.equal(read(["result"]).transfer,"unknown");
  assert.equal(read(fields).transfer,"untested");
  assert.deepEqual(trace(free).audience,fields);
  assert.equal(trace(free).outside.status,"quiet");
  for (let block=0;block<4;block++) {
    const path = trace(free,{block});
    assert.equal(path.hops[block].status,"undelivered");
    assert.deepEqual(path.hops[block].omitted,[]);
    assert.deepEqual(path.hops[block].sent,fields);
    for (const h of path.hops.slice(block+1)) {
      assert.equal(h.status,"unreached");
      assert.deepEqual(h.known,[]);
    }
    assert.deepEqual(path.audience,[]);
  }
  assert.deepEqual(draft("science","chair",["result"],free,"sample").sent,["result"]);
  assert.equal(trace({...free, cost:1}).hops[0].status,"quiet");
});

test("peer can ask, cannot dictate an answer or bypass the researcher", () => {
  const c = {...free,cost:.51};
  const path = trace(c);
  assert.equal(path.outside.status,"asked");
  assert.deepEqual(trace(c,{noQuestion:true}).hops,trace({...c,peer:false}).hops);
  assert.deepEqual(trace({...free,cost:1}).chair,[]);
  assert.throws(()=>trace({...free,cost:NaN}));
});

test("a warning result grants no authority and pressure does not alter the evidence", () => {
  const stopped = structuredClone(setup);
  stopped.open.gate.safety = {day:4,file:"check",by:"B",verdict:"stop"};
  for (const urgent of [true,false]) {
    const a = release(stopped,["result"],urgent,0);
    const b = release(stopped,fields,urgent,0);
    assert.equal(a.released || b.released,false);
    assert.equal(a.feasibility,false);
    assert.equal(a.draw,b.draw);
    assert.ok(a.risk < b.risk);
    assert.equal(release(stopped,["result"],urgent,0,true).risk,b.risk);
    assert.equal(release(stopped,[],urgent,0).relief,0);
  }
});

test("registered design repeats four conditions and never counts missing reports as omissions", () => {
  const original=structuredClone(setup);
  const result=runStudy(setup);
  assert.deepEqual(result,runStudy(setup));
  assert.deepEqual(setup,original);
  assert.equal(result.blocks.length,4);
  for (const {rows,summary:s} of result.blocks) {
    assert.equal(rows.length,18);
    assert.equal(s.atPublic,s.intact+s.someLoss);
    assert.ok(s.atPublic <= s.atChair);
    assert.ok(s.allLost <= s.someLoss);
    for (const row of rows) {
      assert.equal(row.outputs.length,4);
      for (const fix of row.restored) {
        assert.ok(fix.fields.length);
        if (fix.at==="chair" || fix.at==="news") assert.equal(fix.executive.sameJudgment,true);
      }
    }
  }
  for (const row of result.pressure)
    assert.equal(row.fragile+row.sameCount+row.interrupted+row.moreMissing+row.fewerMissing,18);
});

test("frozen sources reproduce and an unregistered opening fails without printing private data", () => {
  for (const [file,sha] of Object.entries(pin.files))
    assert.equal(createHash("sha256").update(readFileSync(file)).digest("hex"),sha,file);
  const r=spawnSync(process.execPath,["--import","tsx","scripts/uncertainty-benchmark.ts","score"],
    {input:JSON.stringify({setup:{...setup,reader:{...setup.reader,secret:"DO_NOT_EXPOSE"}}}),encoding:"utf8"});
  assert.equal(r.status,2);
  assert.equal(r.stdout,"");
  assert.doesNotMatch(r.stderr,/DO_NOT_EXPOSE/);
});
