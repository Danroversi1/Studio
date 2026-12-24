// Every procedural world is isolated. Metadata describes the report itself,
// not the truth of the embedded proposition. A report can be learned later.
import {readFileSync} from "node:fs";
import {checkedSnapshot,observed} from "../../lib/rehearsal/story-records";
import {makeCase,cut} from "../recall-cases";
import {checkArchive} from "../witnessed-hunches";

type Packet = {id:string;question:string;words:string[]};

function observe(p:Packet) {
  if (p.words.length !== 5 || !p.id || !p.question) throw Error("Malformed public fixture");
  const {input,permitted} = makeCase(0,[p.question,"unused","unused",p.question],false);
  const scope = {...cut,branch:"v6/"+p.id};
  input.branch = scope.branch;
  for (let i=0;i<5;i++) {
    const f = input.facts[i];
    f.text = p.words[i];
    f.sourceRef = "statement/"+p.id+"/"+i;
    f.receipts[0].day = f.day+1;
    f.receipts[0].beat = 2;
  }
  const frame = checkedSnapshot(input,input);
  checkArchive(frame.facts);
  const rows = observed(frame,scope).filter(r=>r.received.day<scope.day ||
    (r.received.day===scope.day && r.received.beat<scope.beat));
  if (rows.length!==5 || rows.some((r,i)=>r.id!==permitted[i])) throw Error("Visibility violation");
  return {id:p.id,reader:scope.reader,branch:scope.branch,project:scope.project,
    asOf:{day:scope.day,beat:scope.beat,revision:scope.revision,recordedAt:scope.recordedAt},
    receipts:rows.map(r=>({...r,id:p.id+"-"+r.id,reader:scope.reader}))};
}

const cases:Packet[]=JSON.parse(readFileSync(0,"utf8"));
process.stdout.write(JSON.stringify(cases.map(observe)));
