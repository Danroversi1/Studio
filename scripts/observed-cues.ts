// Candidate offline extractor. Trusted ingestion must seal the actual words
// and any separately witnessed dependencies when received. This reader cannot
// tell whether a writer smuggled hindsight into the words themselves.
import {checkedSnapshot,observed,type Recorded} from "../lib/rehearsal/story-records";
import type {Domain} from "./witnessed-hunches";

type Cut = Recorded & {project:string;branch:string;reader:string};
const version="cue-v1";
// An axis names an observed link, never a motivation or a later outcome.
// A source can underlie two reports, an obligation two proposed time slots.
const byDomain={
  evaluation:["data","reconstruction","preprocessing","model"],
  interview:["source","document"],
  commitment:["obligation"],
} as const;
type Axis=typeof byDomain[Domain][number];
const rules:Record<Domain,Record<string,RegExp>>={
  evaluation:{ratio:/\b\d+\s*(?:\/|of)\s*\d+\b/i,percentage:/\d\s*%/,replay:/\breplays?\b/i},
  commitment:{condition:/\b(if|unless)\b/i,clock:/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/,relativeDay:/\b(tonight|tomorrow)\b/i},
  interview:{quantity:/\d/,modal:/\b(may|could|might)\b/i,pauseMark:/…|\.\.\./},
};
const name=(x:unknown):x is string=>typeof x==="string" && !!x.trim() && x===x.trim();
const known=(x:unknown):x is Domain=>name(x) && Object.hasOwn(rules,x);
const key=(x:unknown):x is number=>typeof x==="number" && Number.isSafeInteger(x) && x>0;
function fields(text:string,names:string[]) {
  const data:Record<string,unknown>=JSON.parse(text);
  if(!data || Object.keys(data).length!==names.length || !names.every(n=>Object.hasOwn(data,n)) ||
      !name(data.subject)) throw Error("Unexpected observation fields");
  return data;
}

// One exact private receipt. Never pass the audit or fact IDs to policy.
// Only the literal surface and shared axes are candidate features.
export function observedCues(input:unknown,cut:Cut,id:string) {
  if(![cut.project,cut.branch,cut.reader,id].every(name) || cut.branch==="canon")
    throw Error("Expected a named private rehearsal history");
  const s=checkedSnapshot(input,cut);
  if(s.revision!==cut.revision || s.recordedAt!==cut.recordedAt) throw Error("Wrong archive cut");
  const seen=observed(s,cut);
  const evidence=new Map(s.facts.map(f=>[f.id,f]));
  const refs=new Set<string>(),revisions=new Set<number>();
  const receipt=(fact:string,kind:"observation"|"lineage")=>{
    const row=evidence.get(fact);
    const prefix=version+"/"+kind+"/";
    if(!row || row.source!=="emerged" || !row.sourceRef.startsWith(prefix) ||
        !name(row.sourceRef.slice(prefix.length)) || row.receipts.length!==1 ||
        row.revision>=row.receipts[0].revision) throw Error("Expected a private cue receipt");
    const {day,beat,recordedAt,revision}=row.receipts[0];
    if(refs.has(row.sourceRef) || revisions.has(row.revision) || revisions.has(revision))
      throw Error("Reused evidence reference or revision");
    refs.add(row.sourceRef);
    revisions.add(row.revision).add(revision);
    return {day,beat,recordedAt,revision};
  };
  const now=seen.find(f=>f.id===id);
  const received=receipt(id,"observation");
  if(!now || received.day!==cut.day || received.beat!==cut.beat ||
     received.revision!==cut.revision || received.recordedAt!==cut.recordedAt)
    throw Error("Observation must be captured at receipt");
  const {domain,subject,words,family}=fields(now.text,["domain","subject","words","family"]);
  if(!known(domain) || !name(words) || !name(subject) || !name(family))
    throw Error("Invalid observation");
  const surface=Object.entries(rules[domain]).filter(([,re])=>re.test(words)).map(([k])=>k);
  const trials=new Map<Axis,Map<number,number>>();
  const lineage:{id:string;received:Recorded}[]=[];
  const axes:readonly Axis[]=byDomain[domain];
  for(const item of seen) {
    if(!item.sourceRef.startsWith(version+"/lineage/")) continue;
    const at=receipt(item.id,"lineage");
    if(at.revision>=received.revision) throw Error("Unordered lineage receipt");
    // No within-beat ordering assumption, even with earlier archive revision.
    if(at.day===received.day && at.beat===received.beat) continue;
    const link=fields(item.text,["subject","domain","family","axis","trial","dependency"]);
    if(!known(link.domain) || !name(link.family)) throw Error("Missing lineage identity");
    if(link.subject!==subject || link.domain!==domain || link.family!==family) continue;
    const axis=axes.find(a=>a===link.axis);
    if(!axis || !key(link.trial) || !key(link.dependency)) throw Error("Unknown lineage");
    const table=trials.get(axis)??new Map<number,number>();
    if(table.has(link.trial) && table.get(link.trial)!==link.dependency)
      throw Error("Conflicting lineage");
    table.set(link.trial,link.dependency);
    trials.set(axis,table);
    lineage.push({id:item.id,received:at});
  }
  // Two distinct trials explicitly linked to one dependency are evidence
  // of sharing. Different IDs alone can never establish independence.
  const shared=axes.filter(axis=>{
    const table=trials.get(axis);
    return table && table.size>new Set(table.values()).size;
  });
  return {surface,shared:shared.length?shared:null,audit:{version,id,received,subject,domain,family,
    project:cut.project,branch:cut.branch,reader:cut.reader,
    lineage:lineage.sort((a,b)=>a.received.revision-b.received.revision)}};
}
