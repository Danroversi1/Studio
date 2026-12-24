// Candidate OFFLINE producer of forward probabilities. No live writes.
// Its only cues are literal private observations and witnessed dependency
// links. The trusted writer must seal the words, identities and lineage.
import {checkedSnapshot,type Recorded,type Time} from "../lib/rehearsal/story-records";
import {observedCues} from "./observed-cues";
import {checkArchive,estimate,witnessLedger,type Call} from "./witnessed-hunches";

type Cue = ReturnType<typeof observedCues>;
type Cut = Recorded & {project:string;branch:string;reader:string};
type Example = {cue:Cue;call:Call};
const earlier=(a:Time,b:Time)=>a.day<b.day || (a.day===b.day && a.beat<b.beat);

// Same retrieval rule for either channel. Abstain with no overlap.
// A distinct family contributes at most one weighted observation.
function predict(current:Cue, history:Example[]) {
  const at=current.audit.received;
  const eligible=history.filter(({call:c})=>c.closed && earlier(c.closed.received,at) &&
    c.closed.received.revision<at.revision);
  function channel(key:"surface"|"shared") {
    const now:readonly string[]=current[key]??[];
    let weight=0,bad=0,matched=0;
    for(const {cue,call} of eligible) {
      const prior:readonly string[]=cue[key]??[];
      const overlap=prior.filter(x=>now.includes(x)).length;
      if(!overlap) continue;
      const w=overlap/new Set([...prior,...now]).size;
      weight+=w;
      bad+=w*Number(call.closed!.adverse);
      matched++;
    }
    return {p:matched ? (1+bad)/(2+weight) : null,matched};
  }
  const surface=channel("surface"), structure=channel("shared");
  const {surfaceWeight:w,trust}=estimate(eligible.map(e=>e.call));
  const probability=w===null || surface.p===null || structure.p===null ? null :
    w*surface.p+(1-w)*structure.p;
  return {surface:surface.p,structure:structure.p,probability,surfaceWeight:w,trust,
    coverage:{surface:surface.matched,structure:structure.matched}};
}

// The writer reserves a forecast ID before logging the observation.
// Reconstruct each past cue at its own cut, never using today's provenance.
// A discrepancy with either stored channel stops the comparison.
export function forecastAtReceipt(input:unknown,cut:Cut,id:string) {
  const current=observedCues(input,cut,id);
  const {subject,domain,reader,branch,project,family}=current.audit;
  if(domain==="commitment" && subject===reader) throw Error("Cannot forecast oneself");
  const s=checkedSnapshot(input,cut);
  const relevant=s.facts.filter(f=>f.sourceRef.startsWith("cue-v1/") ||
    f.sourceRef.startsWith("witness-v2/"+domain+"/"));
  checkArchive(relevant);
  const refs=new Map(relevant.map(f=>[f.sourceRef,f]));
  if(refs.size!==relevant.length) throw Error("Duplicate observation binding");
  const key="cue-v1/observation/";
  const forecastId=s.facts.find(f=>f.id===id)!.sourceRef.slice(key.length);
  if(s.facts.some(f=>f.id===forecastId)) throw Error("Forecast identifier already used");
  const {entries}=witnessLedger({reader,domain,branch,project}).advance(s,cut);
  const history:Example[]=[];
  for(const call of entries) {
    if(call.forecast.family===family) throw Error("Repeated incident family");
    const row=refs.get(key+call.id);
    const at=row?.receipts[0];
    if(!row || !at || at.day!==call.received.day || at.beat!==call.received.beat ||
       at.revision>=refs.get(call.ref)!.revision) throw Error("Missing decision-time observation");
    const past={project,reader,branch,day:at.day,beat:at.beat,revision:at.revision,recordedAt:at.recordedAt};
    const facts=relevant.filter(f=>f.id===row.id || (f.sourceRef.startsWith("cue-v1/lineage/") &&
      f.receipts[0].revision<at.revision && earlier(f.receipts[0],at)))
      .map(f=>({...f,receipts:[{...f.receipts[0],permissions:[]}]}));
    const cue=observedCues({...past,facts},past,row.id);
    if(cue.audit.domain!==domain || cue.audit.subject!==call.forecast.subject || cue.audit.family!==call.forecast.family)
      throw Error("Cue does not belong to this question");
    const then=predict(cue,history);
    if(then.surface!==call.forecast.surface || then.structure!==call.forecast.structure ||
       then.surfaceWeight!==call.forecast.surfaceWeight || then.probability!==call.forecast.probability)
      throw Error("Forecast cannot be reproduced at its observation");
    history.push({cue,call});
  }
  const {surface,structure,probability,surfaceWeight,trust,coverage}=predict(current,history);
  const signal=probability===null || probability===.5 ? null :
    {feeling:probability>.5 ? "unease" : "trust",strength:Math.abs(2*probability-1)};
  return {signal,receipt:{owner:reader,subject,domain,family,surface,structure},
    audit:{forecastId,cue:current.audit,coverage,probability,surfaceWeight,trust}};
}
