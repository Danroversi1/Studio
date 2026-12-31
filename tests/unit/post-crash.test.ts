import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { study, postCrash } from "../../lib/rehearsal/post-crash";

const primary = {cost:.5,audience:.5,urgent:true,peer:false,qa:true,airtime:.5};
test("the public statement is sufficient for the primary question but not the answer",()=>{
  for (const peer of [true,false]) {
    const p = postCrash({...primary,peer});
    assert.deepEqual(p.statement,["result","reach"]);
    assert.equal(p.prompt,peer?"sample":null);
    assert.equal(p.ask,"sample");
    assert.equal(p.answer,"sample");
    assert.deepEqual(p.audience,["result","reach","sample"]);
    const blocked = postCrash({...primary,peer,qa:false});
    assert.equal(blocked.ask,p.ask);
    assert.equal(blocked.status,"withheld");
    assert.deepEqual(blocked.audience,p.statement);
    assert.deepEqual(postCrash({...primary,peer,urgent:false}).statement,["result","sample","reach"]);
  }
});
test("a public critique can change the question, never speaker clearance or original publication",()=>{
  const withPeer = {...primary,airtime:.7,peer:true};
  const response = postCrash(withPeer);
  const without = postCrash(withPeer,{withhold:true});
  assert.equal(response.ask,"sample");
  assert.equal(without.ask,null);
  assert.deepEqual(response.statement,without.statement);
  assert.deepEqual(response.maySay,without.maySay);
  assert.equal(postCrash({...withPeer,qa:false}).answer,null);
  assert.equal(postCrash({...withPeer,airtime:.9}).ask,null);
  for(const blocked of [{missing:"company"},{missing:"investigator"},{noDelivery:true},{noStatement:true}]) {
    const silent = postCrash(withPeer,blocked);
    assert.deepEqual([silent.prompt,silent.ask,silent.answer,silent.audience],[null,null,null,[]]);
  }
});
test("the full corrected timeline reproduces the registered outcomes and isolates public facts",()=>{
  const result = study();
  const fingerprint = createHash("sha256").update(JSON.stringify(result)).digest("hex");
  assert.equal(fingerprint,"528cf3e5a25b6b32f43b31f544d237401e2279d1f9cec203cc591c1ced095834");
  const saved = readFileSync("benchmarks/learning-emergence-v12b.paired.json","utf8");
  assert.equal(saved,JSON.stringify({fingerprint,...result},null,2)+"\n");
  for (const b of result.blocks) {
    assert.equal(b.rows.length,18);
    for(const r of b.rows) {
      for(const path of [r.plain,r.peer]) {
        assert.ok(!path.audience.includes("confidence"));
        if (!b.qa) assert.deepEqual(path.audience,r.statement);
      }
    }
  }
  for (const {path} of result.primary) {
    assert.deepEqual(path.before,[]);
    assert.ok(path.ledger.entries.filter(e=>e.kind==="public").every(e=>
      ["statement","interview"].includes(e.at.id) && !e.facts.includes("confidence")));
  }
});
