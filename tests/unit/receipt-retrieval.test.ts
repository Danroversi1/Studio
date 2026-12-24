import test from "node:test";
import assert from "node:assert/strict";
import {retrieve,summarize,type Encoder} from "../../scripts/receipt-retrieval";
import {makeCase,cut} from "../../scripts/recall-cases";
const demo=makeCase(0,["needle","haystack","bundle","missing"],false);
const embed:Encoder=words=>words.some(x=>x==="needle"||x==="haystack") ? [1,0]:[0,1];
test("foreign, backfilled, later or simultaneous text never reaches the encoder",()=>{
  const inputs:string[]=[];
  const out=retrieve(demo.input,cut,demo.query,"embedding",words=>{inputs.push(words.join(" "));return embed(words);});
  assert.equal(inputs.filter(w=>w==="needle").length,1);
  assert.deepEqual(out,{ranked:["m0"],eligible:demo.permitted});
  const altered=structuredClone(demo.input);
  for(const row of altered.facts.slice(5)) row.text="not even a JSON object";
  assert.deepEqual(retrieve(altered,cut,demo.query,"embedding",embed),out);
  assert.deepEqual(retrieve({...altered,facts:altered.facts.reverse()},cut,demo.query,"embedding",embed),out);
});
test("a later archive instant, foreign history or unwitnessed importance cannot enter the result",()=>{
  const later=structuredClone(demo.input);
  later.recordedAt=later.facts[0].receipts[0].recordedAt="2026-12-24T00:00:00.000002Z";
  assert.deepEqual(retrieve(later,cut,demo.query,"combined",embed).ranked,[]);
  for(const change of [{branch:"other"},{project:"elsewhere"},{revision:99},{reader:""},{recordedAt:""}])
    assert.throws(()=>retrieve(demo.input,{...cut,...change},demo.query,"embedding",embed));
  const extra=structuredClone(demo.input);
  extra.facts[0].text=JSON.stringify({words:"haystack",importance:1,answer:true});
  assert.throws(()=>retrieve(extra,cut,demo.query,"embedding",embed));
  assert.deepEqual(retrieve(demo.input,cut,demo.query,"combined",()=>null).ranked,[]);
  assert.deepEqual(retrieve(demo.input,cut,demo.query,"lexical",()=>{throw Error("Unexpected vector");}).ranked,[]);
});
test("age and importance can break ties but never rescue an irrelevant match",()=>{
  const copy=structuredClone(demo.input);
  copy.facts[1].text=JSON.stringify({words:"haystack",importance:1});
  assert.deepEqual(retrieve(copy,cut,demo.query,"embedding",embed).ranked,["m0","m1"]);
  assert.deepEqual(retrieve(copy,cut,demo.query,"combined",embed).ranked,["m1","m0"]);
});
test("score false retrievals as well as abstentions and reject even one leaked candidate",()=>{
  const base={gold:"a",eligible:["a","b"],permitted:["a","b"],ranked:["b","a"]};
  const rows=[base,{...base,ranked:[]},{...base,gold:null,ranked:["a"]},{...base,gold:null,ranked:[]}];
  assert.equal(summarize(rows,1).hits,0);
  assert.deepEqual(summarize(rows,3),{k:3,positives:2,negatives:2,hits:1,returned:3,
    recall:.5,precision:.3333,abstainWhenAnswerable:.5,abstainWhenEmpty:.5,leaked:0,omitted:0});
  assert.equal(summarize([{...base,ranked:[]}],1).precision,null);
  assert.throws(()=>summarize([{...base,eligible:["a","b","future"]}],1),/leaked/);
  assert.throws(()=>summarize([{...base,ranked:["a"],eligible:["a"]}],1),/omitted/);
});
