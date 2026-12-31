import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { forecast, publicPacket, rollbackArchive, scoreRollback } from "../../lib/rehearsal/rollback-case";
import { checkedSnapshot, observed } from "../../lib/rehearsal/story-records";

test("public time and historical archive time are distinct, including retrospective records",()=>{
  const s = rollbackArchive();
  assert.deepEqual(publicPacket(s,"2025-04-24"),[]);
  const early = publicPacket(s,"2025-04-28");
  assert.deepEqual(early.map(f=>f.id),["update"]);
  assert.deepEqual(publicPacket(s,"2025-04-29").map(f=>f.id),["update","reversal"]);
  assert.deepEqual(publicPacket(s,"2025-05-01").map(f=>f.id),["update","reversal"]);
  const detail = publicPacket(s,"2025-05-02").find(f=>f.id==="rollback")!;
  assert.equal(detail.occurred.day,4);
  assert.equal(detail.received.day,8);
  assert.deepEqual(publicPacket(s,"2025-05-02","2025-05-02T23:59:59Z"),[]);
});

test("replacing or removing every future account leaves the earlier packet and forecast unchanged",()=>{
  const s = rollbackArchive();
  const cutoff = publicPacket(s,"2025-04-25");
  for(const remove of [false,true]) {
    const changed = rollbackArchive();
    if(remove) changed.facts=changed.facts.slice(0,1);
    else for(const f of changed.facts.slice(1)) f.text="Future evidence rewritten";
    const earlier = publicPacket(checkedSnapshot(changed,s),"2025-04-25");
    assert.deepEqual(earlier,cutoff);
    assert.deepEqual(forecast(earlier),forecast(cutoff));
  }
});

test("public records establish neither a personal reading nor a permission to speak",()=>{
  const s = rollbackArchive();
  assert.deepEqual(observed(s,{...s,reader:"researcher"}),[]);
  assert.deepEqual(observed(s,{...s,reader:"public"},"broadcast"),[]);
  assert.throws(()=>observed(s,{...s,reader:"public",branch:"other"}));
  assert.throws(()=>publicPacket(s,"2025-05-02","2027-01-01T00:00:00Z"));
  const partial = observed(s,{...s,reader:"public",revision:1});
  assert.deepEqual(partial,[]);
});

test("omitted qualifications and premature public claims fail the separate checks",()=>{
  const s = rollbackArchive();
  s.facts.find(f=>f.id==="tests")!.text="Positive evaluations";
  s.facts.find(f=>f.id==="rollback")!.receipts[0].day=4;
  const result=scoreRollback(checkedSnapshot(s,s));
  assert.equal(result.qualifications.retained,2);
  assert.equal(result.timeline.datedFacts,10);
  assert.equal(result.days.find(d=>d.date==="2025-04-28")!.match,false);
});

test("the file reproduces a known-case audit and reports the miss and abstention separately",()=>{
  const result = scoreRollback();
  assert.equal(JSON.stringify(result,null,2)+"\n",readFileSync("benchmarks/rollback-case.json","utf8"));
  assert.deepEqual(result.timeline,{matchedDays:9,totalDays:9,datedFacts:11,expectedFacts:11});
  assert.deepEqual(result.qualifications,{retained:3,expected:3});
  assert.equal(result.decision.evidenceOnly.accuracy,null);
  assert.equal(result.decision.persistence.correct,0);
  assert.equal(result.independentValidation,false);
});
