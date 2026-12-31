import assert from "node:assert/strict";
import {test} from "node:test";
import {intuition,response,type Tag} from "../../lib/rehearsal/intuition";
import {checkedSnapshot,type Fact} from "../../lib/rehearsal/story-records";

function sample(options:{reader?:string;feedbackBeat?:number;later?:boolean;other?:boolean}={}) {
  const recordedAt="2026-12-23T00:00:00Z";
  const scope={project:"fiction",branch:"local",reader:null,day:6,beat:4,revision:10,recordedAt};
  const facts:Fact[]=[];
  const tags:Record<string,Tag>={};
  const add=(id:string,day:number,tag:Tag,beat=1,reader="a")=>{
    const stamp={day,beat,revision:facts.length+1,recordedAt};
    facts.push({...stamp,id,source:"assumption",sourceRef:"fixture",text:id,
      receipts:[{...stamp,permissions:[],reader}]});
    tags[id]=tag;
  };
  const cue:Tag={kind:"pattern",domain:"evaluation",features:["uniform","repeated"],stress:0};
  for(let i=1;i<=4;i++) {
    add("c"+i,i,cue);
    add("f"+i,options.feedbackBeat?6:i,{kind:"feedback",earlier:"c"+i,feeling:"unease",adverse:true},
      options.feedbackBeat??2,options.reader);
  }
  add("current",6,options.other?{...cue,domain:"commitment",features:["conditional"]}:cue,2);
  if(options.later) add("truth",6,{ kind:"feedback",earlier:"current",feeling:"relief",adverse:false},3);
  const s=checkedSnapshot({...scope,facts},scope);
  return intuition(s,{...scope,reader:"a",beat:2},tags,"current");
}
test("no gut feeling from another observer, domain, simultaneous or future feedback",()=>{
  for (const opts of [{reader:"b"},{feedbackBeat:2},{feedbackBeat:3},{other:true}]) {
    const r=sample(opts);
    assert.equal(r.signal,null);
    assert.equal(r.audit.resolved,0);
    assert.equal(r.audit.trust,.5);
  }
  assert.deepEqual(sample(),sample({later:true}));
});
test("gut confidence is scored only after observable outcomes and never reveals its trace",()=>{
  const {signal,audit}=sample();
  assert.deepEqual(Object.keys(signal!),["feeling","strength"]);
  assert.equal(signal!.feeling,"unease");
  assert.equal(audit.scored,2);
  assert.equal(audit.hits,2);
  assert.equal(audit.matches.length,4);
  assert.equal(response(signal,.4),"check");
  assert.equal(response(signal,.99),"act");
  assert.equal(response(null,0),"dismiss");
  const delayed=sample({feedbackBeat:1});
  assert.ok(delayed.signal);
  assert.equal(delayed.audit.scored,0);
});
