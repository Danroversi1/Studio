import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
const read=f=>JSON.parse(readFileSync("benchmarks/"+f+".json","utf8"));
const cases=read("v13-review/cases");
function baseline(packet) {
  const {observedHarm,proposedChange}=packet;
  return JSON.parse(execFileSync(process.execPath,["scripts/public-decision-baseline.mjs"],{
    input:JSON.stringify({observedHarm,proposedChange}),encoding:"utf8"})).decision;
}
const results=cases.map(({name,early,late,known})=>{
  assert(early.date<late.date);
  const guess=baseline(early);
  if(!known) {
    const earlyInput=read("v13-review/separate-input"),after=read("v13-review/separate-target");
    assert.equal(earlyInput.url,early.url);
    assert.equal(after.url,late.url);
    assert.equal(guess,baseline(earlyInput));
    assert.equal(guess,read("v13-blind-forecast").decision);
    assert.equal(late.decision,after.decision);
  }
  assert(late.carried.every(c=>early.caveats.includes(c)));
  const missed=early.caveats.filter(c=>!late.carried.includes(c));
  return {name,kind:known?"known outcome":"target withheld from scorer",
    cutoff:early.date,publisher:early.org,announcement:late.date,privateReceipt:null,internalDecisionTime:null,
    earlyCaveats:early.caveats.length,reportedAgain:late.carried.length,notRepeated:missed,
    forecast:guess,action:late.decision,match:guess===late.decision,persistenceCorrect:late.decision==="maintain"};
});
console.log(JSON.stringify(results,null,2));
