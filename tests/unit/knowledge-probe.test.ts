import test from "node:test";
import assert from "node:assert/strict";
import {knowledgeAtPromise} from "../../scripts/knowledge-probe";
import type {Fact} from "../../lib/rehearsal/story-records";

// Fictional controls only. The same promise, obligation and cancellation
// are present in every arm. Nothing is inferred about Johnny's motive.
const who={project:"fixture",branch:"counterfactual",reader:"Marie"};
const question={reader:who.reader,subject:"Johnny",promise:"evening",obligation:"work"};
const stamp=(beat:number,revision:number)=>({
  day:1,beat,revision,recordedAt:"2026-12-24T00:00:00.0000"+String(revision).padStart(2,"0")+"Z",
});
const cut={...who,...question,...stamp(9,12)};
function fact(kind:string,occurred:number,received:number,rev:number,change:object={}):Fact {
  const id="event-"+rev;
  return {...stamp(occurred,rev),id,source:"assumption",sourceRef:"knowledge-probe-v1/"+id,
    text:JSON.stringify({...question,kind,...change}),
    receipts:[{...stamp(received,rev+1),reader:who.reader,permissions:[]}]};
}
const fixed=[fact("obligation",1,1,1),fact("promise",4,4,3),fact("cancellation",6,6,5)];
const frame=(...extra:Fact[])=>({...who,...stamp(12,16),facts:[...fixed,...extra]});
const ask=(...extra:Fact[])=>knowledgeAtPromise(frame(...extra),cut);
const earlier=fact("aware",2,7,7);
const later=fact("first-awareness",5,7,9);

test("Marie can learn after the cancellation that Johnny knew before the promise",()=>{
  const base=frame(), seen=frame(earlier);
  assert.deepEqual(seen.facts.slice(0,3),base.facts);
  assert.equal(knowledgeAtPromise(base,cut),"unknown");
  assert.equal(knowledgeAtPromise(seen,cut),"known-before");
  assert.equal(knowledgeAtPromise({...seen,facts:seen.facts.filter(f=>f.id!==earlier.id)},cut),"unknown");
  assert.equal(ask(fact("aware",5,7,9)),"unknown");
  assert.equal(ask(later),"first-learned-later");
  assert.equal(ask(fact("first-awareness",4,7,9)),"unknown");
  assert.equal(ask(fact("first-awareness",2,7,9)),"known-before");
});

test("neither a same-beat delivery nor a later archive revision can answer Marie's earlier question",()=>{
  for(const delivery of [9,10]) assert.equal(ask(fact("aware",2,delivery,7)),"unknown");
  assert.equal(ask(fact("aware",2,7,13)),"unknown");
  assert.equal(knowledgeAtPromise(frame(earlier),{...cut,recordedAt:stamp(9,7).recordedAt}),"unknown");
  assert.equal(knowledgeAtPromise(frame(earlier),{...cut,revision:7}),"unknown");
  assert.equal(knowledgeAtPromise(frame(earlier),{...cut,revision:8}),"known-before");
  assert.equal(ask(earlier,fact("first-awareness",5,10,9)),"known-before");
});

test("wrong observer, subject, obligation or branch cannot supply a missing clue",()=>{
  for(const change of [{reader:"other"},{subject:"other"},{promise:"other"},{obligation:"other"}])
    assert.equal(ask(fact("aware",2,7,7,change)),"unknown");
  for(const change of [{project:"other"},{branch:"sibling"},{reader:"Johnny"},{reader:null}])
    assert.throws(()=>knowledgeAtPromise({...frame(earlier),...change},cut));
  assert.throws(()=>ask({...earlier,receipts:[{...earlier.receipts[0],reader:"Johnny"}]}));
  assert.throws(()=>ask({...earlier,source:"emerged"}));
  assert.throws(()=>ask(fact("aware",2,7,7,{motive:"supplied"})));
});

test("ambiguous controls and contradictory first-awareness evidence fail closed",()=>{
  assert.throws(()=>ask(earlier,later),/Contradictory/);
  assert.throws(()=>ask(later,earlier),/Contradictory/);
  assert.throws(()=>ask(fact("first-awareness",3,7,7),later),/Contradictory/);
  assert.throws(()=>ask(fact("promise",2,7,7)),/ambiguous/);
  assert.throws(()=>knowledgeAtPromise({...frame(),facts:fixed.slice(0,2)},cut),/Missing/);
  assert.throws(()=>ask(fact("aware",2,7,6)),/revision/);
});
