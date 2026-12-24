import {test} from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {classifyCheck,type CheckRecord} from "../../scripts/check-opportunity";

const possible:CheckRecord={
  visibleAt:1,authorityAt:1,requestOpen:2,requestCloses:5,decisionAt:8,
  firstFeasibleResult:6,independent:true,provenanceKnownAt:1,actionLogComplete:true,
  proposedAt:null,filedAt:null,learnedResultAt:null
};
test("a missing or dependent opportunity never becomes a choice to skip it",()=>{
  assert.equal(classifyCheck(possible),"available independent check not pursued");
  for (const key of ["visibleAt","authorityAt","requestOpen","requestCloses","firstFeasibleResult",
      "independent","provenanceKnownAt"])
    assert.equal(classifyCheck({...possible,[key]:null}),"insufficient record");
  assert.equal(classifyCheck({...possible,actionLogComplete:false}),"insufficient record");
  assert.equal(classifyCheck({...possible,independent:false}),"shared evidence");
  for (const overrides of [{authorityAt:7},{visibleAt:8},{firstFeasibleResult:8},{provenanceKnownAt:7}])
    assert.equal(classifyCheck({...possible,...overrides}),"window unavailable");
});
test("distinguish asking, filing and actually seeing a result in time",()=>{
  const requested={...possible,proposedAt:2,filedAt:3,learnedResultAt:7};
  assert.equal(classifyCheck(requested),"result witnessed");
  assert.equal(classifyCheck({...requested,learnedResultAt:8}),"filed without witnessed result at decision");
  assert.equal(classifyCheck({...requested,learnedResultAt:12,filedAt:9}),"proposed without verified filing at decision");
  assert.equal(classifyCheck({...possible,proposedAt:2,actionLogComplete:false}),"proposed without verified filing at decision");
  assert.throws(()=>classifyCheck({...requested,learnedResultAt:2}));
  assert.throws(()=>classifyCheck({...possible,firstFeasibleResult:1}));
});
test("extract separate archived histories without re-running any study",()=>{
  const saved=execFileSync(process.execPath,["scripts/competence-archive.mjs"],{encoding:"utf8"});
  assert.equal(saved,readFileSync("benchmarks/competence-archive.json","utf8"));
  const {v11,v12b,v13}=JSON.parse(saved);
  for (const [i,report,filed,receipt] of [[2,2,2,7],[6,3,26,31]]) {
    const entry=v11.calendar[i];
    assert.deepEqual([entry.proposed,entry.report,entry.filed,entry.receipt,entry.outcome],
      [2,report,filed,receipt,"different"]);
  }
  assert.deepEqual(v12b.sampleReceipts.map((x:{reader:string;day:number})=>[x.reader,x.day]),
    [["safety",11],["science",12],["chair",12],["peer",18],["news",18],["public",18]]);
  assert.deepEqual(v12b.statement,["result","reach"]);
  assert.deepEqual([v12b.question,v12b.answer],["sample","sample"]);
  for(const s of v12b.ordinary.byStage)
    assert.deepEqual([s.published,s.restored,s.absent,s.askedAboutInputsInstead],[8,7,3,3]);
  assert.deepEqual(v13.priorSources,["assumption"]);
});
