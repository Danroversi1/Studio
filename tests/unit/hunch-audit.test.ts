import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";

function replay(file:string,args:string[]) {
  const actual=execFileSync(process.execPath,args,{encoding:"utf8",maxBuffer:2*1024*1024});
  assert.equal(actual,readFileSync("benchmarks/v13-review/"+file+".json","utf8"));
  return JSON.parse(actual);
}
test("v13 analysis reproduces matched histories, pressure controls and distinct hypothetical receipts",()=>{
  const report=replay("analysis",["--import","tsx","scripts/hunch-audit.ts"]);
  const [johnny,marie,news]=report.people;
  assert.deepEqual(johnny.full.slice(0,4).map((x:{rows:{strength:number}[]})=>x.rows[8].strength),
    [.703448,.909836,.87931,.727869]);
  for(const subset of report.subsets) {
    assert.equal(subset.fixedTrust.trust,.5);
    assert.equal(subset.fixedTrust.feeling,subset.omitted.length<=2?"trust":null);
  }
  assert.equal(johnny.ablations[8].stress85CouplingOff.strength,.703448);
  assert.deepEqual(report.people.map((r:{variants:{priorOnly:{resolved:number}}[]})=>r.variants[0].priorOnly.resolved),[0,0,1]);
  const alarm=marie.variants[1].followUp[1];
  assert.deepEqual([alarm.savedUpdate,alarm.adverse,alarm.move,alarm.day46,alarm.hypotheticalDay47],
    [false,false,"check",.7,.625]);
  assert.equal(news.full[1].stats.check.fa,1);
  for(const person of report.people) {
    const [normal,pressure]=person.variants.map((v:{seedSensitivity:unknown})=>v.seedSensitivity);
    assert.equal(normal.seeds.length,256);
    for(let i=0;i<256;i++) assert.deepEqual(normal.seeds[i].omitted,pressure.seeds[i].omitted);
    for(const arm of [normal,pressure]) {
      assert.equal(arm.curve.reduce((n:number,b:{count:number})=>n+b.count,0),2560);
      assert.ok(arm.curve.every((b:{unique:number})=>b.unique<=10));
    }
  }
});
test("all scene labels stay experimental and separate from the public baseline",()=>{
  const html=execFileSync(process.execPath,["scripts/hunch-review.mjs"],{encoding:"utf8"});
  assert.match(html,/Experimental assumption/);
  const scores=replay("case-scores",["scripts/score-public-cases.mjs"]);
  assert.deepEqual(scores.map((s:{match:boolean})=>s.match),[false,true,false,true]);
  assert.ok(scores.every((s:{privateReceipt:unknown})=>s.privateReceipt===null));
});
