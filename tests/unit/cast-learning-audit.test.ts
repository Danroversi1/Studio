import test from "node:test";
import assert from "node:assert/strict";
import {castLearningAudit,partnerOutcome,bookingFamily} from "../../scripts/cast-learning-audit";
import {witnessLedger} from "../../scripts/witnessed-hunches";
import type {Fact,Snapshot} from "../../lib/rehearsal/story-records";
import {exchange,replacement} from "../../lib/rehearsal/evening-evidence";
import {reserve} from "../../lib/rehearsal/intention-book";
import type {Performance} from "../../lib/rehearsal/route-experience";

const actors=Array.from({length:10},(_,i)=>"actor-"+i);
const stamp=(day:number,revision:number)=>({day,beat:0,revision,recordedAt:"2026-12-24T00:00:00Z"});
const cut={...stamp(5,20),project:"fixture",branch:"isolated",actors};
function item(reader:string,owner:string,i:number,answer=false):Fact {
  const family="incident-"+i,at=2*i+Number(answer)+1,rev=2*at-1;
  const forecast=owner+"-"+i;
  const id=answer?"result-"+forecast:forecast;
  return {...stamp(at,rev),id,source:"emerged",sourceRef:"witness-v2/evaluation/"+id,
    text:JSON.stringify({owner,subject:"report-"+i,family,domain:"evaluation",...(answer?
      {kind:"resolution",forecast,verdict:"different"}:
      {kind:"forecast",surface:.9,structure:.1,action:"dismiss"})}),
    receipts:[{...stamp(at,rev+1),reader,permissions:[]}]};
}
function personal(reader:string,owner:string=reader):Snapshot {
  const {actors:_,...scope}=cut;
  return {...scope,reader,facts:[item(reader,owner,0),item(reader,owner,0,true),
    item(reader,owner,1),item(reader,owner,1,true)]};
}
test("ten distinct identities can learn from the same incidents without pooling experience",()=>{
  const views=actors.map(id=>personal(id));
  const report=castLearningAudit(cut,views);
  assert.equal(report.length,10);
  for(const row of report) {
    assert.deepEqual(row.questions?.[0],{domain:"evaluation",issued:2,pending:0,resolved:2,
      paired:2,scored:1,hits:1,brier:(1-.9)**2,allBrier:(.25+(1-.9)**2)/2,trust:.548,weightIdentified:true});
    assert.equal(row.questions?.[1].issued,0);
    assert.equal(row.questions?.[2].issued,0);
  }
  assert.deepEqual(castLearningAudit({...cut,actors:[...actors].reverse()},views.reverse()),report);
  assert.doesNotMatch(JSON.stringify(report),/report-|witness-v2|incident-|recordedAt|verdict/);
});
test("a colleague's forecast and its answer are visible without becoming my track record",()=>{
  const [a,b,c]=actors;
  const own=personal(a),copy=personal(b,a),pending=personal(c);
  pending.facts.pop();
  const results=castLearningAudit(cut,[own,copy,pending]);
  assert.equal(results[0].questions?.[0].scored,1);
  assert.equal(results[1].questions?.[0].issued,0);
  assert.equal(results[1].questions?.[0].weightIdentified,false);
  assert.equal(results[2].questions?.[0].pending,1);
  assert.equal(results[2].questions?.[0].scored,0);
  assert.equal(results[3].inputs,"missing");
  assert.equal(results[3].questions,null);
  const ledger=witnessLedger({project:cut.project,branch:cut.branch,reader:b,domain:"evaluation"});
  assert.equal(ledger.advance(copy,cut).trust,.5);
  assert.throws(()=>ledger.advance(personal(b),cut),/Rewritten/);
});
test("a resolution about another report or without an owner cannot teach the reader",()=>{
  for (const change of [{subject:"wrong"},{owner:""},{owner:null}]) {
    const s=personal(actors[0]);
    const r=s.facts[3];
    r.text=JSON.stringify({...JSON.parse(r.text),...change});
    assert.throws(()=>castLearningAudit(cut,[s]));
  }
  const s=personal(actors[0]);
  const r=s.facts[3];
  r.text=JSON.stringify({...JSON.parse(r.text),owner:actors[1]});
  assert.equal(castLearningAudit(cut,[s])[0].questions?.[0].scored,0);
  assert.throws(()=>castLearningAudit(cut,[s,s]),/duplicate/);
  assert.throws(()=>castLearningAudit(cut,[{...s,branch:"sibling"}]),/snapshot/);
  assert.throws(()=>castLearningAudit(cut,[{...s,reader:null}]),/reader/);
});
test("booking ownership survives a move and only the partner's own delivered act can settle it",()=>{
  const a:Performance={actor:"a",partner:"b",concern:"a-private",role:"initiator",day:6,
    kind:"home",move:"plan",intensity:80,committed:false};
  const b:Performance={...a,actor:"b",partner:"a",role:"responder",concern:"b-private"};
  const booking=reserve(a,b);
  const keep=(actor:string,day:number)=>({actor,day,move:"protect",reason:"time takes priority",acceptsTomorrow:true} as const);
  const move=exchange({booking},[keep("a",7),
    {actor:"b",day:7,move:"renegotiate",reason:"another priority",acceptsTomorrow:true}]);
  assert.equal(partnerOutcome(booking,move,"a","b"),null);
  const end=exchange(replacement(move),[{actor:"a",day:8,move:"cancel",reason:"a separate plan",acceptsTomorrow:false},keep("b",8)]);
  assert.equal(partnerOutcome(booking,end,"a","b"),null);
  assert.deepEqual(partnerOutcome(booking,end,"b","a"),
    {owner:"b",subject:"a",family:bookingFamily(booking),domain:"commitment",occurredDay:8,verdict:"cancelled"});
  const attended=exchange(replacement(move),[keep("a",8),keep("b",8)]);
  assert.equal(partnerOutcome(booking,attended,"a","b")?.verdict,"attended");
  assert.throws(()=>partnerOutcome(booking,end,"b","other"),/wrong/i);
  assert.throws(()=>partnerOutcome({...booking,due:19},end,"a","b"),/booking/);
  assert.throws(()=>partnerOutcome(booking,{...end,notices:[]}, "b","a"),/delivery/);
});
test("the same outcome can reinforce opposite strategies for two observers",()=>{
  const [a,b]=actors;
  const first=personal(a),second=personal(b);
  for (const i of [0,2]) {
    const row=second.facts[i];
    row.text=JSON.stringify({...JSON.parse(row.text),surface:.1,structure:.9});
  }
  const fit=(view:Snapshot)=>witnessLedger({
    project:cut.project,branch:cut.branch,reader:view.reader!,domain:"evaluation",
  }).advance(view,cut);
  const aBefore=fit(first),bBefore=fit(second);
  assert.equal(aBefore.surfaceWeight,1);
  assert.equal(bBefore.surfaceWeight,0);
  // One observer later sees a different result. This can never revise
  // either frozen call, or change the other observer's evidence.
  const amended=structuredClone(second);
  const result=amended.facts[3];
  result.text=JSON.stringify({...JSON.parse(result.text),verdict:"consistent"});
  const alternative=fit(amended);
  assert.equal(alternative.entries[1].forecast.probability,bBefore.entries[1].forecast.probability);
  assert.equal(alternative.trust,.388);
  assert.equal(bBefore.trust,.548);
  assert.deepEqual(fit(first),aBefore);
});

test("an old ownerless receipt is not promoted to a personal forecast",()=>{
  const older=personal(actors[0]);
  for(const fact of older.facts) {
    fact.sourceRef=fact.sourceRef.replace("witness-v2/","witness-v1/");
    const body=JSON.parse(fact.text);
    delete body.subject;
    delete body.owner;
    fact.text=JSON.stringify(body);
  }
  const result=castLearningAudit(cut,[older]);
  assert.equal(result[0].questions?.[0].paired,0);
  assert.equal(result[0].questions?.[0].scored,0);
});
