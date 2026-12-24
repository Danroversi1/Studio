// Synthetic interface probes only. They are never eligible study observations.
import test from "node:test";
import assert from "node:assert/strict";
import {witnessLedger} from "../../scripts/witnessed-hunches";
import type {Fact} from "../../lib/rehearsal/story-records";
const who={project:"fixture",branch:"offline-single-lineage",reader:"m",domain:"commitment" as const};
const time=(day:number,revision:number,beat=1)=>({day,beat,revision,recordedAt:"2026-12-23T10:00:00.000001Z"});
const sample=(id:string,day:number,rev:number,data:object,beat=1):Fact=>({
  id,...time(day,rev,beat),source:"emerged",sourceRef:"witness-v2/commitment/"+id,
  text:JSON.stringify({owner:"m",subject:"j",domain:"commitment",family:"a",...data}),
  receipts:[{...time(day,rev+1,beat),reader:"m",permissions:[]}],
});
const packet=(facts:Fact[],day:number,rev:number,beat=1)=>({
  project:who.project,reader:who.reader,branch:who.branch,...time(day,rev,beat),facts,
});
const guess={kind:"forecast",surface:.8,structure:.2,action:"dismiss"};
const outcome={kind:"resolution",forecast:"f",verdict:"attended"};
const warm=[
  sample("w",0,0,{...guess,family:"warm"},0),
  sample("wr",0,2,{...outcome,forecast:"w",verdict:"cancelled",family:"warm"},1),
];
const first=sample("f",1,1,guess);
const late=sample("r",2,3,outcome);
late.receipts[0]={...late.receipts[0],day:4};

test("a delayed receipt closes a dismissed hunch exactly once, on the witnessed day",()=>{
  const book=witnessLedger(who);
  const active=sample("f",1,4,guess);
  const s=packet([...warm,active],1,5);
  const pending=book.advance(s,s);
  assert.equal(pending.trust,.5);
  assert.equal(pending.surfaceWeight,1);
  pending.entries[1].forecast.probability=.1;
  const silence=packet([...s.facts,{...sample("other",3,7,{}),sourceRef:"ordinary/checked",text:"Checked"}],3,8);
  assert.equal(book.advance(silence,silence).scored,0);
  const complete=packet([...silence.facts,{...late,revision:6,receipts:[{...late.receipts[0],revision:9}]}],4,9);
  const after=book.advance(complete,complete);
  assert.equal(after.brier,.8**2);
  assert.ok(Math.abs(after.trust-.422)<1e-12);
  assert.equal(after.scored,1);
  assert.equal(after.entries[1].closed?.occurred.day,2);
  assert.equal(after.entries[1].closed?.received.day,4);
  assert.equal(after.entries[1].forecast.probability,.8);
  assert.deepEqual(book.advance(complete,complete),after);
});
test("an unobserved world outcome, a different reader, and an assumption cannot train",()=>{
  for (const evidence of [{...late,receipts:[]},{...late,receipts:[{...late.receipts[0],reader:"other"}]},
      {...late,source:"assumption" as const}]) {
    const s=packet([first,evidence],4,4);
    assert.throws(()=>witnessLedger(who).advance(s,s));
  }
  for(const branch of ["canon","sibling","reset"]) {
    const s={...packet([first],1,2),branch};
    assert.throws(()=>witnessLedger(who).advance(s,s));
  }
});
test("unknown, generic and cross-domain results never settle a forecast",()=>{
  for(const verdict of ["moved","declined","checked","unknown","silence","consistent","toString","pending"]) {
    const s=packet([first,sample("r",2,3,{...outcome,verdict})],2,4);
    assert.throws(()=>witnessLedger(who).advance(s,s),/nonterminal/);
  }
  for (const changed of [{forecast:"other"},{family:"other"},{domain:"interview"},{label:true}]) {
    const s=packet([first,sample("r",2,3,{...outcome,...changed})],2,4);
    assert.throws(()=>witnessLedger(who).advance(s,s));
  }
});
test("same beat, repeated families, duplicate and conflicting receipts fail atomically",()=>{
  const book=witnessLedger(who);
  const a=packet([first],1,2);
  book.advance(a,a);
  for (const variants of [[sample("r",1,3,outcome)],[sample("f2",2,3,guess)],
      [late,sample("r2",5,5,outcome)],[late,sample("r2",5,5,{...outcome,verdict:"cancelled"})]]) {
    const bad=packet([first,...variants],5,6);
    assert.throws(()=>book.advance(bad,bad));
    assert.equal(book.advance(a,a).scored,0);
  }
  const laterBeat=packet([first,sample("r",1,3,outcome,2)],1,4,2);
  assert.equal(book.advance(laterBeat,laterBeat).paired,1);
});
test("a later import cannot rewrite a past forecast or its observation window",()=>{
  const book=witnessLedger(who);
  const state=packet([first],3,2);
  book.advance(state,state);
  const edits=[packet([sample("f",1,1,{...guess,probability:.1})],4,2),packet([],4,2),
    packet([first,sample("r",2,3,outcome)],4,4),packet([first],2,2),
    {...packet([first],4,4),recordedAt:"2026-12-23T10:00:00.000000Z"}];
  for(const later of edits) assert.throws(()=>book.advance(later,later));
  assert.throws(()=>book.advance(state,time(3,3)),/pinned/);
  assert.equal(book.advance(state,state).entries[0].forecast.probability,null);
});
test("channel fit is unidentified when channels agree and can favor either one after receipt",()=>{
  for (const [x,y,w] of [[.2,.2,null],[.2,.8,1],[.8,.2,0],[null,.2,null]] as const) {
    const f=sample("f",1,1,{...guess,surface:x,structure:y});
    const s=packet([f,late],4,4);
    const r=witnessLedger(who).advance(s,s);
    assert.equal(r.surfaceWeight,w);
    assert.equal(r.scored,0);
    assert.equal(r.trust,.5);
  }
  const two=packet([first,late,sample("f2",5,5,{...guess,family:"b"}),
    sample("r2",6,7,{...outcome,forecast:"f2",family:"b",verdict:"cancelled"})],6,8);
  const r=witnessLedger(who).advance(two,two);
  assert.ok(r.surfaceWeight!==null && Math.abs(r.surfaceWeight-.5)<1e-10);
  assert.equal(r.scored,1);
});
test("the same reader's other question requires its own explicit answer",()=>{
  for (const [domain,verdict] of [["evaluation","different"],["interview","omissionConfirmed"]] as const) {
    const s=packet([sample("f",1,1,{...guess,domain}),sample("r",3,3,{...outcome,domain,verdict})],3,4);
    for (const f of s.facts) f.sourceRef=f.sourceRef.replace("commitment",domain);
    const r=witnessLedger({...who,domain}).advance(s,s);
    assert.equal(r.paired,1);
    assert.equal(r.surfaceWeight,1);
    assert.equal(r.trust,.5);
  }
});
test("same-day future imports, duplicate archive revisions and unseen answers cannot change a call",()=>{
  const answer=sample("r",2,3,outcome);
  const early="2026-12-23T10:00:00.000000Z";
  const older={...answer,recordedAt:early,receipts:[{...answer.receipts[0],recordedAt:early}]};
  for (const bad of [older,{...answer,revision:2}]) {
    const s=packet([first,bad],2,4);
    assert.throws(()=>witnessLedger(who).advance(s,s),/archive|revision/);
  }
  const s=packet([first,sample("r",2,3,{...outcome,verdict:"cancelled"}),
    sample("f2",2,5,{...guess,family:"b"})],2,6);
  const r=witnessLedger(who).advance(s,s);
  assert.equal(r.surfaceWeight,1);
  assert.equal(r.entries[1].forecast.probability,null);
});
test("a second domain is isolated, and claims supplied by a caller cannot become predictions",()=>{
  const other={...sample("q",2,3,{...guess,domain:"interview"}),sourceRef:"witness-v2/interview/q"};
  const state=packet([first,other],2,4);
  assert.equal(witnessLedger(who).advance(state,state).entries.length,1);
  for(const change of [{probability:.9},{surface:null,structure:null,action:"act"},{surfaceWeight:1}]) {
    const bad=packet([sample("f",1,1,{...guess,...change})],1,2);
    assert.throws(()=>witnessLedger(who).advance(bad,bad));
  }
});
test("a forecast of a future cancellation cannot score a prior event delivered late",()=>{
  const s=packet([first,{...late,day:0}],4,4);
  assert.throws(()=>witnessLedger(who).advance(s,s),/Unmatched/);
});

test("a backfill between cue and forecast archive cannot choose the mixture",()=>{
  const cue={...sample("obs",4,3,{words:"If possible"}),sourceRef:"cue-v1/observation/second"};
  const pastAnswer=sample("answer",2,5,outcome);
  const call=sample("second",4,7,{...guess,family:"second"});
  const state=packet([first,cue,pastAnswer,call],4,8);
  const book=witnessLedger(who);
  const r=book.advance(state,state);
  assert.equal(r.surfaceWeight,0);
  assert.equal(r.entries[1].forecast.surfaceWeight,null);
  assert.equal(r.entries[1].forecast.probability,null);
  assert.throws(()=>book.advance(packet([first,pastAnswer,call],4,8),state),/binding/);
});
test("a later receipt cannot launder an already archived future cancellation",()=>{
  const call=sample("f",1,3,guess);
  const known={...late,revision:1,receipts:[{...late.receipts[0],revision:5}]};
  const s=packet([call,known],4,5);
  assert.throws(()=>witnessLedger(who).advance(s,s),/Unmatched/);
});
