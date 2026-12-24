import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {cut,makeCase} from "../../scripts/recall-cases";
import {retrieve,summarize} from "../../scripts/receipt-retrieval";

const root="benchmarks/receipt-recall-v1";
const read=(s:string)=>JSON.parse(readFileSync(root+s+".json","utf8"));
test("retrieval registration still matches and all 34 lexical controls replay without vectors",()=>{
  const pin=read(".pin"), saved=read(".results");
  for(const [file,digest] of Object.entries(pin.inputs))
    assert.equal(createHash("sha256").update(readFileSync(file)).digest("hex"),digest,file);
  assert.equal(saved.sha,pin.sha);
  const packets:string[][]=read("");
  assert.equal(packets.length,17);
  const rows=packets.flatMap((p,i)=>[false,true].map(negative=>{
    const {input,query,permitted,gold}=makeCase(i,p,negative);
    return {...retrieve(input,cut,query,"lexical",()=>{throw Error("Model required");}),gold,permitted};
  }));
  assert.deepEqual(([1,3] as const).map(k=>summarize(rows,k)),saved.results[0].metrics);
});
test("candidate coverage cannot pass the top-choice and abstention gate",()=>{
  const {results}=read(".results");
  const [lexical,plain,combined]=results;
  for(const arm of results) {
    const [first,third]=arm.metrics;
    assert.equal(arm.cases.length,17);
    for(const row of [first,third]) {
      assert.equal(row.leaked+row.omitted,0);
      assert.equal(row.hits,arm.cases.filter((x:{answerRank:number|null})=>x.answerRank && x.answerRank<=row.k).length);
      const correctSkips=arm.cases.filter((x:{wrongOnEmpty:boolean})=>!x.wrongOnEmpty).length;
      assert.equal(row.abstainWhenEmpty,Number((correctSkips/row.negatives).toFixed(4)));
    }
    if(arm===lexical) continue;
    const baseline=lexical.metrics[0];
    assert.equal(first.recall>baseline.recall && first.precision>=baseline.precision &&
      first.abstainWhenEmpty>=baseline.abstainWhenEmpty,false);
  }
  assert.deepEqual([plain.metrics[0].hits,combined.metrics[0].hits,combined.metrics[1].hits],[0,4,17]);
  const diagnostic=read(".audit").checks;
  assert.equal(diagnostic.length,17);
  for(const row of diagnostic) {
    assert.equal(row.decoyFirst,true);
    assert.equal(row.combinedHit,combined.cases[row.case-1].answerRank===1);
    assert.equal(row.equalHit,false);
  }
});
