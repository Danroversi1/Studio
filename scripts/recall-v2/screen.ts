// Synthetic benchmark boundary. No learned ranker handles mixed archives.
// The CLI only accepts five passages and two queries per family, without a key.
import {readFileSync} from "node:fs";
import {checkedSnapshot,observed} from "../../lib/rehearsal/story-records";
import {makeCase,cut} from "../recall-cases";
import {checkArchive} from "../witnessed-hunches";
import {isDeepStrictEqual} from "node:util";

type Entry={id:string;text:string};
type Family={id:string;memories:Entry[];queries:Entry[]};
const allowed=["m0","m1","m2","m3","m4"];
// Same token normalization as the archived lexical arm. Never feed this
// token set to either transformer. Both receive the original sentences.
const stops=new Set(("a an and are as at be been by can could did do does for from had has have he her his how i "+
  "in is it its of on or our she that the their they this to was were what when where which who why will with would").split(" "));
const tokens=(text:string)=>new Set((text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu)??[])
  .filter(w=>!stops.has(w)));
function lexical(query:string,text:string) {
  const a=tokens(query),b=tokens(text);
  return [...a].filter(t=>b.has(t)).length/Math.max(1,new Set([...a,...b]).size);
}

function screen(family:Family,query:Entry) {
  // Reuse the original v1 receipt schedule and forbidden exact matches.
  // No answer position or importance is exposed to the models.
  const {input}=makeCase(0,[query.text,"unused","unused",query.text],false);
  for(const [i,entry] of family.memories.entries())
    input.facts[i].text=JSON.stringify({words:entry.text,importance:.5});
  const frame=checkedSnapshot(input,input);
  checkArchive(frame.facts);
  const visible=observed(frame,cut).filter(x=>x.received.day<cut.day ||
    (x.received.day===cut.day && x.received.beat<cut.beat));
  if(!isDeepStrictEqual(visible.map(x=>x.id).sort(),allowed)) throw Error("Visibility error");
  const mapped=visible.map(item=>{
    const entry=family.memories[allowed.indexOf(item.id)];
    const text=JSON.parse(item.text).words;
    if(text!==entry.text) throw Error("Receipt mismatch");
    return {id:entry.id,text,lexical:lexical(query.text,text)};
  });
  return {id:query.id,text:query.text,memories:mapped};
}

const packets:Family[]=JSON.parse(readFileSync(0,"utf8"));
if(!Array.isArray(packets) || !packets.length || packets.some(f=>f.memories.length!==5 || f.queries.length!==2))
  throw Error("Bad packet size");
process.stdout.write(JSON.stringify(packets.flatMap(f=>f.queries.map(q=>screen(f,q)))));
