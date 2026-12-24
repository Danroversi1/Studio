// Synthetic fixtures only. Each family has one answerable question and one
// unanswered question. The hidden exact matches are deliberately tempting.
import type {Fact,Snapshot} from "../lib/rehearsal/story-records";
import type {Reader} from "./receipt-retrieval";
export const context={project:"test",branch:"offline",reader:"observer"};
const instant="2026-12-24T00:00:00.000001Z";
export const cut:Reader={...context,day:8,beat:2,revision:16,recordedAt:instant};
export function makeCase(index:number,packet:string[],negative:boolean) {
  const [question,answer,decoy,missing]=packet;
  const query=negative ? missing : question;
  const options=[answer,decoy,"The gardener planted onions in a clay pot.",
    "A musician repaired a broken violin.","Fresh bread cooled beside the window."];
  const facts:Fact[]=[];
  function insert(id:string,words:string,day:number,importance:number,reader=context.reader,
    beat=1,rev=2*facts.length+1,at=instant) {
    const stamp={day,beat,revision:rev,recordedAt:at};
    facts.push({...stamp,id,text:JSON.stringify({words,importance}),source:"assumption",sourceRef:"recall-v1/"+id,
      receipts:[{...stamp,revision:rev+1,reader,permissions:[]}]});
  }
  // Rotate IDs, age and importance independently of the ranker.
  for(let slot=0;slot<5;slot++) {
    insert("m"+slot,options[(slot+5-index%5)%5],slot+1,((slot*3+index)%5)/4);
  }
  insert("another",query,6,1,"someone-else");
  insert("later",query,6,1);
  facts.at(-1)!.receipts[0].day=9;
  insert("simultaneous",query,8,1,context.reader,2);
  insert("backfill",query,7,1,context.reader,1,17);
  const input:Snapshot={...cut,reader:null,revision:18,day:10,facts};
  const permitted=["m0","m1","m2","m3","m4"];
  return {input,query,permitted,gold:negative ? null : permitted[index%5]};
}
