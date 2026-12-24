// No provider or network access. Call with a local, hash-pinned JSON file.
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {retrieve,summarize,type Encoder} from "./receipt-retrieval";
import {makeCase,cut} from "./recall-cases";
const model="wink-embeddings-sg-100d@1.1.0";
const sha="ee21d840774c8cdc31ac46695f51fd5052432c1605baa965c8077712b8d75068";
const files=["benchmarks/receipt-recall-v1.md","benchmarks/receipt-recall-v1.json",
  "lib/rehearsal/story-records.ts","scripts/witnessed-hunches.ts","scripts/receipt-retrieval.ts",
  "scripts/recall-cases.ts","scripts/receipt-recall-study.ts","tests/unit/receipt-retrieval.test.ts"];
const hash=(data:Buffer)=>createHash("sha256").update(data).digest("hex");
const pin={model,sha,inputs:Object.fromEntries(files.map(f=>[f,hash(readFileSync(f))]))};
const pretty=(x:unknown)=>JSON.stringify(x,null,2)+"\n";
function encoder(file:string):Encoder {
  const bytes=readFileSync(file);
  if(hash(bytes)!==sha) throw Error("Wrong vector file");
  const {dimensions,vectors}=JSON.parse(bytes.toString("utf8"));
  if(dimensions!==100 || !vectors) throw Error("Missing vectors");
  return words=>{
    const means=new Array<number>(100).fill(0);
    let count=0;
    for(const word of words) if(Object.hasOwn(vectors,word)) {
      for(let j=0;j<100;j++) means[j]+=vectors[word][j];
      count++;
    }
    return count ? means.map(x=>x/count) : null;
  };
}
const [mode,file,...rest]=process.argv.slice(2);
if(mode==="pin" && !file) process.stdout.write(pretty(pin));
else {
  if(mode!=="score" || !file || rest.length) throw Error("Expected pin or score with a local vector file");
  if(readFileSync("benchmarks/receipt-recall-v1.pin.json","utf8")!==pretty(pin))
    throw Error("Study changed after registration");
  const encode=encoder(file);
  const packets:string[][]=JSON.parse(readFileSync(files[1],"utf8"));
  const results=(["lexical","embedding","combined"] as const).map(ranking=>{
    const rows=packets.flatMap((packet,i)=>[false,true].map(negative=>{
      const {input,query,gold,permitted}=makeCase(i,packet,negative);
      const result=retrieve(input,cut,query,ranking,encode);
      return {...result,gold,permitted};
    }));
    const metrics=([1,3] as const).map(k=>summarize(rows,k));
    const cases=packets.map((_,i)=>{
      const {ranked,gold}=rows[2*i];
      return {case:i+1,answerRank:ranked.indexOf(gold!)+1||null,wrongOnEmpty:rows[2*i+1].ranked.length>0};
    });
    return {ranking,metrics,cases};
  });
  process.stdout.write(pretty({model,sha,families:packets.length,results}));
}
