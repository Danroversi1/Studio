// Exploratory check designed AFTER seeing the ranks. Keep the primary
// script and its pin untouched. Never use this comparison to retune v1.
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {retrieve,type Encoder} from "./receipt-retrieval";
import {makeCase,cut} from "./recall-cases";

const root="benchmarks/receipt-recall-v1";
const read=(file:string)=>JSON.parse(readFileSync(file,"utf8"));
const sha=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
const pin=read(root+".pin.json");
for (const [path,digest] of Object.entries(pin.inputs)) assert.equal(sha(readFileSync(path)),digest);
const bytes=readFileSync(process.argv[2]);
assert.equal(sha(bytes),pin.sha);
const {vectors}=JSON.parse(bytes.toString("utf8"));
// Independent reconstruction of the frozen mean-vector encoding.
const embed:Encoder=words=>{
  const matches=words.filter(w=>Object.hasOwn(vectors,w));
  return matches.length===0 ? null : Array.from({length:100},(_,j)=>
    matches.reduce((sum,key)=>sum+vectors[key][j],0)/matches.length);
};
const saved=read(root+".results.json");
assert.equal(saved.sha,pin.sha);
const packets:string[][]=read(root+".json");
const checks=packets.map((packet,index)=>{
  const {input,query,gold,permitted}=makeCase(index,packet,false);
  const decoy=permitted[(index+1)%5];
  function order(archive:typeof input,arm:"embedding"|"combined") {
    const {eligible,ranked}=retrieve(archive,cut,query,arm,embed);
    assert.deepEqual(eligible,permitted);
    return ranked;
  }
  const original=order(input,"combined"), plain=order(input,"embedding");
  for (const [idx,ranks] of [[1,plain],[2,original]] as const)
    assert.equal(ranks.indexOf(gold!)+1||null,saved.results[idx].cases[index].answerRank);
  const neutral=structuredClone(input);
  for(const row of neutral.facts) if(permitted.includes(row.id))
    row.text=JSON.stringify({...JSON.parse(row.text),importance:.5});
  const equal=order(neutral,"combined");
  return {case:index+1,decoyFirst:plain[0]===decoy,combinedHit:original[0]===gold,equalHit:equal[0]===gold};
});
console.log(JSON.stringify({checks},null,2));
