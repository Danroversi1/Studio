import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hashSnapshot,openSnapshot,type StorySnapshot } from "../../lib/rehearsal/story-snapshot";

const expected = {
  hash:"def5c5b7909a5117643b358d03c59137f1774ea971dac039dfa1afa0ba63ece4",
  project:"fiction-608",branch:"[0.5,0.5,true,true,true,0.5]",kind:"counterfactual" as const,
};
const sample:StorySnapshot = JSON.parse(readFileSync("benchmarks/learning-emergence-v12b.snapshot.json","utf8")).snapshot;
const at = (id:string) => sample.events.find(e=>e.id===id)!;
test("archived evidence stays attached to its observer, story moment and branch",()=>{
  const {view} = openSnapshot(sample,expected);
  const earlier = view("news",at("question"));
  const later = view("news",at("interview"));
  assert.equal(later.heading,"As of story day 18 · Branch 608-B · counterfactual");
  assert.deepEqual(earlier.receipts.map(r=>r.fact),["result","reach"]);
  const answer = later.receipts.find(r=>r.fact==="sample")!;
  assert.equal(later.read(answer).happened.day,11);
  assert.equal(answer.learned.day,18);
  assert.throws(()=>earlier.read(answer),/Unavailable/);
  assert.throws(()=>later.read({...answer,branch:"other"}),/Unavailable/);
  assert.throws(()=>later.read({...answer,source:""}),/Unavailable/);
  assert.throws(()=>view("peer",at("interview")).read(answer),/Unavailable/);
  assert.deepEqual(view("chair",at("release-R17")).receipts,[]);
  assert.throws(()=>view("news",{...at("statement"),day:99}),/Unrecognized/);
});
test("registered fiction cannot silently become an approved world or another history",()=>{
  assert.throws(()=>openSnapshot(sample,{...expected,kind:"canon"}),/Unpinned/);
  assert.throws(()=>openSnapshot({...sample,branch:"other"},expected),/Unpinned/);
  const bad = structuredClone(sample);
  bad.receipts[0].learned=at("crash-608");
  assert.throws(()=>openSnapshot(bad,{...expected,hash:hashSnapshot(bad)}),/provenance/);
  const partial = structuredClone(sample);
  partial.asOf=at("crash-608");
  assert.throws(()=>openSnapshot(partial,{...expected,hash:hashSnapshot(partial)}),/Future/);
});
