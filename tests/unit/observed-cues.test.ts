// Synthetic receipt tests only. No character histories or outcome labels.
import test from "node:test";
import assert from "node:assert/strict";
import {observedCues} from "../../scripts/observed-cues";
import type {Fact} from "../../lib/rehearsal/story-records";

const stamp=(day:number,revision:number)=>({day,beat:1,revision,recordedAt:"2026-12-24T00:00:00.000001Z"});
const who={project:"fiction",reader:"observer",branch:"one"};
const cut={...who,...stamp(4,12)};
function row(id:string,day:number,revision:number,body:object,kind="observation"):Fact {
  return {id,source:"emerged",sourceRef:"cue-v1/"+kind+"/"+id,text:JSON.stringify(body),
    ...stamp(day,revision),receipts:[{...stamp(day,revision+1),reader:who.reader,permissions:[]}]};
}
const words={domain:"evaluation",subject:"v1",family:"incident",words:"20 of 20 replays."};
const now=row("now",4,11,words);
const link=(trial:number,dependency:number,revision:number,edits:object={})=>
  row("link"+revision,2,revision,{subject:"v1",family:"incident",domain:"evaluation",axis:"reconstruction",trial,dependency,...edits},"lineage");
const extract=(...facts:Fact[])=>observedCues({...cut,facts},cut,"now");

test("literal surface cues depend only on this message and domain",()=>{
  const base=extract(now);
  assert.deepEqual(base.surface,["ratio","replay"]);
  assert.deepEqual(base.audit.received,stamp(4,12));
  const label=row("answer",1,1,{verdict:"different",words:"100%"});
  label.sourceRef="witness-v2/evaluation/answer";
  const copy={...now,sourceRef:"cue-v1/observation/secret-50%"};
  assert.deepEqual(extract(copy,label),base);
  assert.doesNotMatch(JSON.stringify(base),/secret|20 of 20|verdict/);
  for(const [domain,utterance,expected] of [
    ["commitment","If I can, tonight at 18:00.",["condition","clock","relativeDay"]],
    ["interview","We may… have 3.",["quantity","modal","pauseMark"]],
    ["evaluation","They say it was independent.",[]],
  ] as const) {
    const cue=extract(row("now",4,11,{domain,subject:"v1",family:"incident",words:utterance}),link(1,3,1));
    assert.deepEqual(cue.surface,expected);
    assert.equal(cue.shared,null);
  }
});

test("only separate witnessed links to one dependency show sharing",()=>{
  const a=link(1,42,1), b=link(2,42,3);
  for(const other of [link(1,42,3),link(2,100,3),link(2,42,3,{axis:"model"}),
    link(2,42,3,{family:"old"}),link(2,42,3,{subject:"other"}),{...b,receipts:[{...b.receipts[0],day:cut.day}]}])
    assert.equal(extract(now,a,other).shared,null);
  const one=extract(now,a,b);
  assert.deepEqual(one.shared,["reconstruction"]);
  assert.deepEqual(one.audit.lineage.map(x=>x.id),["link1","link3"]);
  assert.deepEqual(extract(b,now,a),one);
  const alternate=extract({...now,text:JSON.stringify({...words,words:"Repeated."})},a,b);
  assert.deepEqual(alternate.shared,one.shared);
  assert.notDeepEqual(alternate.surface,one.surface);
  assert.throws(()=>extract(now,a,link(1,57,3)),/Conflicting/);
  assert.throws(()=>extract(now,a,{...b,sourceRef:a.sourceRef}),/Reused/);
  assert.throws(()=>extract(now,a,link(2,0,3)),/Unknown/);
});

test("cue extraction rejects backdated or foreign input and retrospective labels",()=>{
  const observer=now.receipts[0];
  for(const edits of [{day:3},{beat:0},{revision:10},{recordedAt:"2026-12-24T00:00:00.000000Z"},
    {revision:13},{reader:"other"}]) assert.throws(()=>extract({...now,receipts:[{...observer,...edits}]}));
  for(const changes of [{reader:null},{reader:"other"},{project:"elsewhere"},{branch:"other"},
    {day:5},{revision:13}]) assert.throws(()=>observedCues({...cut,...changes,facts:[now]},cut,"now"));
  for(const extra of [{adverse:true},{surface:["safety"]},{domain:"toString"},{words:null}])
    assert.throws(()=>extract(row("now",4,11,{...words,...extra})));
  assert.throws(()=>extract({...now,source:"assumption"}));
  assert.throws(()=>extract({...now,sourceRef:"witness-v2/evaluation/answer"}));
  assert.throws(()=>extract(now,{...link(1,1,1),receipts:[{...observer,revision:2,reader:"other"}]}));
});
