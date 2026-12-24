// These private snapshots are invented solely to test the interface.
import test from "node:test";
import assert from "node:assert/strict";
import type {Fact} from "../../lib/rehearsal/story-records";
import {forecastAtReceipt} from "../../scripts/observed-forecast";
import {witnessLedger,type Domain} from "../../scripts/witnessed-hunches";

const data={
  evaluation:{axis:"reconstruction",first:"20 of 20",other:"100%",yes:"different",no:"consistent"},
  commitment:{axis:"obligation",first:"If possible",other:"Tonight",yes:"cancelled",no:"attended"},
  interview:{axis:"source",first:"3 checks",other:"We may",yes:"omissionConfirmed",no:"scopeConfirmedComplete"},
};
function example(domain:Domain,reader:string,stress:number) {
  const facts:Fact[]=[];
  const pin={project:"fixture",branch:"offline",reader};
  const stamp=(day:number,revision:number)=>({day,beat:1,revision,recordedAt:"2026-12-24T11:00:00Z"});
  const {axis,first,other,yes,no}=data[domain];
  const add=(day:number,id:string,sourceRef:string,body:object)=>{
    const rev=facts.length*2+1;
    facts.push({id,source:"emerged",sourceRef,text:JSON.stringify(body),...stamp(day,rev),
      receipts:[{reader,...stamp(day,rev+1),permissions:[]}]});
  };
  const cuts=[];
  for(let i=0;i<4;i++) {
    const day=4*i+2,family="incident"+i,subject="subject";
    const basis={subject,domain,family};
    const id="observation"+i,forecastId="guess"+i;
    // Same surface on 0, 2, 3. Same observable dependency on 1, 2, 3.
    if(i>0) for(const trial of [1,2]) {
      const key=family+"-"+trial;
      add(day-1,key,"cue-v1/lineage/"+key,{...basis,axis,trial,dependency:9});
    }
    add(day-1,"context"+i,"context/"+i,{stress});
    add(day,id,"cue-v1/observation/"+forecastId,{...basis,words:i===1?other:first});
    const cut={...pin,...stamp(day,facts.length*2)};
    const snapshot=structuredClone({...cut,facts});
    const result=forecastAtReceipt(snapshot,cut,id);
    cuts.push({snapshot,cut,id,result});
    if(i===3) break;
    const prefix="witness-v2/"+domain+"/";
    add(day,forecastId,prefix+forecastId,{...result.receipt,kind:"forecast",action:"dismiss"});
    add(day+1,"answer"+i,prefix+"answer"+i,{...basis,owner:reader,kind:"resolution",
      forecast:forecastId,verdict:i===1?no:yes});
  }
  return cuts;
}

test("three questions learn from private outcomes with neutral pressure and no forced answer",()=>{
  for(const domain of Object.keys(data) as Domain[]) {
    const cases=example(domain,"actor",0);
    const pressure=example(domain,"actor",98);
    assert.deepEqual(cases.map(c=>c.result),pressure.map(c=>c.result));
    const [first,second,third,fourth]=cases.map(c=>c.result);
    assert.equal(first.receipt.structure,null);
    assert.equal(second.receipt.surface,null);
    assert.equal(third.receipt.surface,2/3);
    assert.equal(third.receipt.structure,1/3);
    assert.equal(third.signal,null);
    assert.equal(fourth.audit.surfaceWeight,1);
    assert.deepEqual(fourth.audit.coverage,{surface:2,structure:2});
    assert.deepEqual(fourth.signal,{feeling:"unease",strength:.5});
    assert.equal(fourth.audit.trust,.5);
    const {snapshot,cut}=cases[3];
    const audit=witnessLedger({...cut,domain}).advance(snapshot,cut);
    assert.equal(audit.brier,null);
    assert.equal(audit.allBrier,.25);
  }
});

test("a forecast must replay from its own wording, identity, lineage and observation cut",()=>{
  const {snapshot,cut,id}=example("evaluation","observer",10)[3];
  for(const [key,changes] of [
    ["observation0",{family:"unrelated"}],["observation0",{words:"100%"}],
    ["observation1",{subject:"a different report"}],["observation2",{adverse:true}],
    ["guess2",{surface:.99}],["guess2",{structure:.99}],["guess2",{stress:95}],
    ["incident1-2",{dependency:8}],
  ] as const) {
    const edit=structuredClone(snapshot);
    const target=edit.facts.find(f=>f.id===key)!;
    target.text=JSON.stringify({...JSON.parse(target.text),...changes});
    assert.throws(()=>forecastAtReceipt(edit,cut,id));
  }
  assert.throws(()=>forecastAtReceipt(snapshot,cut,"observation2"));
  const missing=structuredClone(snapshot);
  missing.facts=missing.facts.filter(f=>f.id!=="observation0");
  assert.throws(()=>forecastAtReceipt(missing,cut,id),/decision-time/);
});

test("later lineage and feedback cannot enter an earlier prediction",()=>{
  const {snapshot,cut,id,result}=example("evaluation","observer",10)[3];
  const late=structuredClone(snapshot);
  // First family's provenance arrives after its own prediction. It
  // cannot retrospectively turn that cue into a structural match.
  const pair=late.facts.filter(f=>f.id.startsWith("incident3-"));
  for(const row of pair) row.text=JSON.stringify({...JSON.parse(row.text),family:"incident0"});
  const after=forecastAtReceipt(late,cut,id);
  assert.equal(after.receipt.structure,null);
  assert.equal(after.receipt.surface,result.receipt.surface);
  assert.equal(after.signal,null);
  const feedback=late.facts.find(f=>f.id==="answer0")!;
  feedback.receipts[0].day=cut.day;
  assert.throws(()=>forecastAtReceipt(late,cut,id),/reproduced/);
});
