// Synthetic study only. Each report has its own source reference and two clocks.
import {readFileSync} from "node:fs";
import {checkedSnapshot,observed,type Fact} from "../../lib/rehearsal/story-records";
import {checkArchive} from "../witnessed-hunches";

type World = {id:string; words:string[]; question:string}
const instant="2026-12-24T00:00:00.000001Z";
function project({id,words,question}: World) {
  const reader="observer";
  const n=words.length;
  const scope={reader, project:"test", branch:"v7/"+id,day:n+4,beat:2,revision:2*n+6,recordedAt:instant};
  const facts:Fact[]=[];
  function insert(text:string,day:number,seen:number,owner=reader){
    const index=facts.length;
    const stamp={day,beat:1,revision:index*2+1,recordedAt:instant};
    facts.push({...stamp,id:id+"-"+index,text,source:"assumption",sourceRef:"statement/"+id+"/"+index,
      receipts:[{...stamp,day:seen,beat:2,revision:stamp.revision+1,reader:owner,permissions:[]}]});
  }
  words.forEach((w,i)=>insert(w,i+1,i+2));
  insert(question,n+1,n+2,"other");
  insert(question,n+1,n+5);
  insert(question,n+1,n+4);
  insert(question,n+1,n+3); // beyond the pinned revision
  const input={...scope,day:n+6,reader:null,revision:2*n+8,facts};
  const snapshot=checkedSnapshot(input,input);
  checkArchive(snapshot.facts);
  const rows=observed(snapshot,scope).filter(r=>r.received.day<scope.day ||
    (r.received.day===scope.day && r.received.beat<scope.beat));
  const {branch,project,day,beat,revision,recordedAt}=scope;
  if(rows.length!==n) throw Error("visibility mismatch");
  return {branch,project,reader,asOf:{day,beat,revision,recordedAt},question,
    receipts:rows.map(r=>({...r,reader}))};
}
const worlds:World[]=JSON.parse(readFileSync(0,"utf8"));
process.stdout.write(JSON.stringify(worlds.map(project)));
