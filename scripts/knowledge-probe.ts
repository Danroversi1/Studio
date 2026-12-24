// Offline reference control for an authored fixture. This returns what the
// evidence supports, never a prediction of the observer's beliefs or behaviour.
import {checkedSnapshot,observed,type Recorded,type Snapshot,type Time} from "../lib/rehearsal/story-records";
import {checkArchive} from "./witnessed-hunches";

type Probe = Recorded & {project:string;branch:string;reader:string;subject:string;promise:string;obligation:string};
const prefix="knowledge-probe-v1/";
const kinds=["obligation","promise","cancellation","aware","first-awareness"] as const;
type Kind=typeof kinds[number];
const before=(a:Time,b:Time)=>a.day<b.day || (a.day===b.day && a.beat<b.beat);
const name=(v:unknown)=>typeof v==="string" && v.length>0 && v.trim()===v;

// The story timestamp of an awareness fact dates the evidence about the
// subject. Its receipt dates the observer's access to that evidence. A
// later receipt can legitimately establish earlier knowledge.
export function knowledgeAtPromise(input:unknown,probe:Probe) {
  const {project,branch,reader,subject,promise,obligation}=probe;
  if(![project,branch,reader,subject,promise,obligation,probe.recordedAt].every(name) ||
     !Number.isSafeInteger(probe.revision) || reader===subject || branch==="canon")
    throw Error("Expected a pinned private question");
  const frame=input as Snapshot;
  const snapshot=checkedSnapshot(input,{project,branch,reader,day:frame?.day,beat:frame?.beat});
  const visible=observed(snapshot,probe).filter(item=>
    before(item.received,probe) && item.sourceRef.startsWith(prefix));
  const ids=new Set(visible.map(item=>item.id));
  checkArchive(snapshot.facts.filter(f=>ids.has(f.id)));
  const evidence=new Map<Kind,Time[]>();
  for(const item of visible) {
    if(item.source!=="assumption" || item.sourceRef!==prefix+item.id)
      throw Error("Expected synthetic evidence");
    const data=JSON.parse(item.text);
    if(!data || Object.keys(data).length!==5 ||
       ![data.reader,data.subject,data.promise,data.obligation].every(name) ||
       !kinds.includes(data.kind)) throw Error("Invalid evidence fields");
    if(data.reader!==reader || data.subject!==subject ||
       data.promise!==promise || data.obligation!==obligation) continue;
    const times=evidence.get(data.kind)??[];
    times.push(item.occurred);
    evidence.set(data.kind,times);
  }
  function fixed(kind:Kind) {
    const times=evidence.get(kind);
    if(times?.length!==1) throw Error("Missing or ambiguous control");
    return times[0];
  }
  const work=fixed("obligation"), made=fixed("promise"), cancelled=fixed("cancellation");
  if(!before(work,made) || !before(made,cancelled)) throw Error("Invalid control order");

  // Only an explicit and reliable first-awareness record establishes
  // that the subject did not know earlier. Silence is uninformative.
  const first=evidence.get("first-awareness")??[];
  const seen=[...first,...(evidence.get("aware")??[])];
  if(seen.some(t=>before(t,work)) || first.some(f=>seen.some(t=>before(t,f))))
    throw Error("Contradictory awareness evidence");
  if(seen.some(t=>before(t,made))) return "known-before";
  if(first.some(t=>before(made,t))) return "first-learned-later";
  return "unknown";
}
