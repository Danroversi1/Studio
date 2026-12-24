import {test} from "node:test";
import assert from "node:assert/strict";
import { checkedSnapshot, observed, type Snapshot } from "../../lib/rehearsal/story-records";
import { storyView } from "../../lib/rehearsal/story-view";
import { findings } from "../../lib/rehearsal/writer-packet";
import type { Run, Seed } from "../../lib/rehearsal/types";

const base = {project:"film",branch:"comparison",day:10,beat:5,reader:null};
const record=(day:number,beat:number,revision:number)=>({day,beat,revision,recordedAt:"2026-01-10T10:00:00.00000"+revision+"Z"});
const snapshot:Snapshot = {...base,...record(10,5,3),facts:[{
  ...record(8,2,1),id:"result",source:"assumption",sourceRef:"fictional check",text:"One sample",
  receipts:[{...record(9,2,2),reader:"johnny",permissions:[{...record(10,3,3),allowed:true,channel:"air"}]}],
}]};
test("occurrence, personal receipt, the archive clock and permission are independent",()=>{
  const s=checkedSnapshot(snapshot,base);
  const john={...base,reader:"johnny"};
  assert.deepEqual(observed(s,{...john,day:9,beat:1}),[]);
  assert.equal(observed(s,{...john,day:9,beat:2}).length,1);
  assert.deepEqual(observed(s,{...john,reader:"marie"}),[]);
  assert.deepEqual(observed(s,{...john,recordedAt:record(8,2,1).recordedAt}),[]);
  assert.deepEqual(observed(s,{...john,revision:1}),[]);
  assert.deepEqual(observed(s,{...john,beat:2},"air"),[]);
  assert.deepEqual(observed(s,john,"article"),[]);
  assert.equal(observed(s,john,"air").length,1);
  assert.throws(()=>observed(s,{...john,branch:"other"}));
  assert.throws(()=>checkedSnapshot(s,{...base,reader:"marie"}));
  assert.throws(()=>checkedSnapshot(s,{...base,recordedAt:record(9,2,2).recordedAt}));
  assert.throws(()=>checkedSnapshot(s,{...base,revision:2}));
  const future=structuredClone(s); future.facts[0].receipts[0].day=11;
  assert.throws(()=>checkedSnapshot(future,base));
});

const seed = {day:1,today:"2026-12-22",actors:[{id:"a",name:"Ann"},{id:"b",name:"Bee"}],
 directorBeats:[{day:3,actors:["a"],text:"Late intervention"},{day:1,actors:["b"],text:"Private beat"}],
} as unknown as Seed;
const run = {steps:[{day:1,actor:"a",inbox:[{sender:"b",sent:1,request:"m",text:"Letter",question:"Now?"}]},
 {day:3,actor:"a",feedback:[{request:"m",text:"Secret reply",sent:2,from:"b"}]}],scenes:[]} as unknown as Run;
test("a saved packet cannot borrow a later reply or a bypassed person's private direction",()=>{
  const options={seed,run,savedThrough:1,branch:"Saved test",learning:true,backfill:false,sources:"both",plans:[]};
  const path={day:1,question:"Now?",actor:"a",stakes:[],followUps:[{actor:"a",day:3}]};
  const packet=findings(options,path);
  assert.match(packet,/As of story day 1 · Branch Saved test/);
  assert.match(packet,/Letter/);
  assert.doesNotMatch(packet,/Private beat|Late intervention|Secret reply|Day 3/);
  assert.equal(findings(options,{...path,day:3}),"");
});
test("director receipt trace distinguishes invalid sources from missing legacy dates",()=>{
  const copy=structuredClone(run);
  copy.steps[0].through="2026-12-20";
  copy.steps[0].cue={id:"f",type:"Report",date:"2026-12-19",title:"Unverified report",
    subject:"new",effect:"uncertain",stress:0,happiness:0,concern:"c",reason:"lead"};
  const before=storyView(seed,copy,1,"Private");
  assert.ok(before.items.some(x=>x.source==="assumption" && x.actorId==="a"));
  assert.equal(before.flagged,undefined);
  copy.steps[0].cue.recorded="2026-12-21";
  const after=storyView(seed,copy,1,"Private");
  assert.equal(after.flagged?.[0].actorId,"a");
  assert.doesNotMatch(JSON.stringify(after),/Unverified report|Secret reply/);
});
