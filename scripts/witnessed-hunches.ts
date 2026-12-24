// Offline contract prototype, outside all Studio runtime imports. The producer
// of these structured receipts does not exist in the live engine. Never infer
// a resolution from dialogue, generic observations or a director's answer key.
import {isDeepStrictEqual as same} from "node:util";
import {forecastTrust} from "../lib/rehearsal/forecast-trust";
import {checkedSnapshot, observed, type Fact, type Recorded, type Time} from "../lib/rehearsal/story-records";

const outcomes = {
  evaluation: {different:true, consistent:false},
  commitment: {cancelled:true, attended:false},
  interview: {omissionConfirmed:true, scopeConfirmedComplete:false},
} as const;
export type Domain = keyof typeof outcomes;
const format = "witness-v2/";
// A receipt proves access only. The producer must identify whose call it
// was and what exact person, statement version or retest it was about.
type Attribution = {owner:string;subject:string;family:string;domain:Domain};
type Pin = {project:string;branch:string;reader:string;domain:Domain};
type Forecast = Attribution & {
  kind:"forecast";
  // Channel forecasts are saved before the answer. The upstream policy may
  // be silent, or dismiss a feeling and still see its outcome later.
  surface:number|null; structure:number|null;
  action:"act"|"check"|"dismiss";
};
type Resolution = Attribution & {kind:"resolution";forecast:string;verdict:string};
type Delivery = {id:string;ref:string;occurred:Time;received:Recorded};
type Closed = Delivery & {adverse:boolean};
export type Call = Delivery & {forecast:Forecast & {probability:number|null;surfaceWeight:number|null};closed?:Closed};
const before = (a:Time,b:Time) => a.day<b.day || (a.day===b.day && a.beat<b.beat);
const name = (x:unknown) => typeof x==="string" && !!x.trim() && x.trim()===x;
const probability = (v:unknown) => v===null || (typeof v==="number" && Number.isFinite(v) && v>=0 && v<=1);

function typed(row:Fact,domain:Domain):Forecast|Resolution {
  if (row.source!=="emerged" || row.receipts.length!==1 || !name(row.sourceRef.slice((format+domain+"/").length)))
    throw Error("Expected a private rehearsal receipt");
  const data = JSON.parse(row.text) as Forecast|Resolution;
  if (!data || data.domain!==domain || !name(data.family) || !name(data.owner) || !name(data.subject) ||
      (domain==="commitment" && data.owner===data.subject)) throw Error("Wrong question or attribution");
  const keys=(list:string[])=>same(Object.keys(data).sort(),list.sort());
  if (data.kind==="forecast" && keys(["kind","domain","family","owner","subject","surface","structure","action"]) &&
      [data.surface,data.structure].every(probability) &&
      ["act","check","dismiss"].includes(data.action)) return data;
  if (data.kind==="resolution" && keys(["kind","domain","family","owner","subject","forecast","verdict"]) &&
      name(data.forecast) && name(data.verdict) && Object.hasOwn(outcomes[domain],data.verdict)) return data;
  throw Error("Invalid forecast or nonterminal result");
}

// Least-squares convex stacking on the saved, forward predictions. The
// coefficient is unidentified with no disagreements. Never assume 50/50.
export function estimate(calls:Call[]) {
  let numerator=0,denominator=0,paired=0,hits=0,scored=0,squaredLoss=0;
  for (const {forecast:{surface,structure,probability:p},closed} of calls) {
    if (!closed) continue;
    if (p!==null && p!==.5) {
      scored++;
      // Score the probability stored at the decision, even after dismissal.
      squaredLoss+=(p-Number(closed.adverse))**2;
      if ((p>.5)===closed.adverse) hits++;
    }
    if (surface===null || structure===null) continue;
    const delta=surface-structure;
    numerator+=delta*(Number(closed.adverse)-structure);
    denominator+=delta*delta;
    paired++;
  }
  const resolved=calls.filter(c=>c.closed).length;
  const allBrier=resolved ? (squaredLoss+.25*(resolved-scored))/resolved : null;
  const surfaceWeight = denominator===0 ? null : Math.min(1,Math.max(0,numerator/denominator));
  return {paired,surfaceWeight,hits,scored,allBrier,...forecastTrust(scored,squaredLoss)};
}

// checkedSnapshot validates timestamps. Retain microseconds when comparing
// consecutive revisions, including instants with different UTC offsets.
function micros(s:string) {
  const fraction=s.match(/\.(\d+)/)?.[1]??"";
  return BigInt(Date.parse(s))*1000n+BigInt((fraction+"000000").slice(3,6));
}

export function checkArchive(rows:Fact[],previous?:Recorded) {
  const ordered=rows.flatMap(f=>{
    if (f.receipts.length!==1 || f.receipts[0].revision<=f.revision)
      throw Error("Missing receipt revision");
    return [f,f.receipts[0]];
  }).sort((a,b)=>a.revision-b.revision);
  let last:Recorded|undefined;
  for (const r of ordered) {
    const stamp=micros(r.recordedAt);
    if (last && (r.revision===last.revision || stamp<micros(last.recordedAt)))
      throw Error("Duplicate revision or reversed archive");
    if (previous && (r.revision>previous.revision ? stamp<micros(previous.recordedAt) : stamp>micros(previous.recordedAt)))
      throw Error("Archive crosses an earlier cutoff");
    last=r;
  }
}

// One private, append-only offline history. The supplied cut comes from a
// trusted, ordered manifest. A new history/reset requires a new ledger.
// This fold only reads existing typed receipts. It cannot write to Studio.
export function witnessLedger(identity:Pin) {
  const pin=structuredClone(identity);
  if (![pin.reader,pin.branch,pin.project].every(name) || pin.branch==="canon" ||
      !Object.hasOwn(outcomes,pin.domain)) throw Error("Invalid rehearsal identity");
  let previous:Recorded|undefined;
  let accepted=new Map<string,Fact>();
  let bindings=new Map<string,Fact|null>();
  let calls=new Map<string,Call>();
  function advance(input:unknown,cut:Recorded) {
    const scope={...pin,day:cut.day,beat:cut.beat,revision:cut.revision,recordedAt:cut.recordedAt};
    const snapshot=checkedSnapshot(input,scope);
    if (snapshot.revision!==cut.revision || snapshot.recordedAt!==cut.recordedAt)
      throw Error("Snapshot differs from the pinned cut");
    // observed checks day, beat, revision and archive time, including fractions.
    if (previous) observed(snapshot,{...pin,...previous});
    const seen=observed(snapshot,scope);
    const prefix=format+pin.domain+"/";
    const relevant=snapshot.facts.filter(f=>f.sourceRef.startsWith(prefix));
    // Legacy diagnostic inputs may lack observations. If one is present,
    // bind the mixture to its receipt, even if something arrives between
    // the observation and the archive write for this forecast.
    const cuePrefix="cue-v1/observation/";
    const cues=snapshot.facts.filter(f=>f.sourceRef.startsWith(cuePrefix));
    checkArchive([...relevant,...cues],previous);
    const byCall=new Map(cues.map(c=>[c.sourceRef.slice(cuePrefix.length),c]));
    if(byCall.size!==cues.length) throw Error("Duplicate observation binding");
    for(const c of cues) c.receipts[0].permissions=[];
    for(const [id,binding] of bindings) if(!same(binding,byCall.get(id)??null))
      throw Error("Rewritten observation binding");
    const origins=new Map(bindings);
    // Sharing permissions may change without changing what was witnessed.
    for(const f of relevant) f.receipts[0].permissions=[];
    const facts=new Map(relevant.map(f=>[f.id,f]));
    for (const [id,old] of accepted) if (!same(old,facts.get(id))) throw Error("Rewritten receipt");
    const next=structuredClone(calls), rows=new Map(accepted);
    const families=new Set([...next.values()].map(c=>c.forecast.family));
    const refs=new Set([...rows.values()].map(f=>f.sourceRef));
    const fresh=seen.filter(s=>s.sourceRef.startsWith(prefix) && !rows.has(s.id));
    fresh.sort((a,b)=>a.received.day-b.received.day || a.received.beat-b.received.beat || a.id.localeCompare(b.id));
    for (const entry of fresh) {
      const fact=facts.get(entry.id)!;
      const payload=typed(fact,pin.domain), receipt=fact.receipts[0];
      if (previous && (receipt.revision<=previous.revision || !before(previous,receipt)))
        throw Error("Backfilled private receipt");
      if (refs.has(fact.sourceRef)) throw Error("Reused receipt reference");
      // Seeing a colleague's prediction is not making it. Remember that
      // the copy existed so a later rewrite cannot change its owner.
      refs.add(fact.sourceRef);
      rows.set(fact.id,fact);
      if (payload.owner!==pin.reader) continue;
      const delivery={id:fact.id,ref:fact.sourceRef,occurred:entry.occurred,
        received:{...entry.received,revision:receipt.revision,recordedAt:receipt.recordedAt}};
      if (payload.kind==="forecast") {
        if (families.has(payload.family)) throw Error("Repeated incident family");
        if (before(entry.occurred,entry.received)) throw Error("Forecast must be sealed at decision time");
        families.add(payload.family);
        const cue=byCall.get(fact.id), at=cue?.receipts[0];
        if(cue && (!at || cue.source!=="emerged" || at.revision>=fact.revision ||
            at.day!==receipt.day || at.beat!==receipt.beat)) throw Error("Invalid decision-time observation");
        origins.set(fact.id,cue??null);
        const cutoff=at?.revision??fact.revision;
        const eligible=[...next.values()].filter(c=>c.closed &&
          before(c.closed.received,entry.received) && c.closed.received.revision<cutoff);
        const {surfaceWeight:w}=estimate(eligible);
        const {surface,structure}=payload;
        const p=w===null || surface===null || structure===null ? null :
          w*surface+(1-w)*structure;
        if ((p===null || p===.5) && payload.action!=="dismiss") throw Error("Action without signal");
        next.set(fact.id,{...delivery,forecast:{...payload,probability:p,surfaceWeight:w}});
      } else {
        const prior=next.get(payload.forecast);
        if (!prior || prior.forecast.family!==payload.family || prior.forecast.subject!==payload.subject ||
            prior.closed ||
            !before(prior.received,entry.received) || prior.received.revision>=receipt.revision ||
            (pin.domain!=="interview" && (prior.received.revision>=fact.revision ||
              !before(prior.received,entry.occurred))))
          throw Error("Unmatched, simultaneous or duplicate result");
        // An omission can already exist when the reporter asks. A future
        // attendance or retest forecast cannot score an already finished event.
        const table:Readonly<Record<string,boolean>>=outcomes[pin.domain];
        prior.closed={...delivery,adverse:table[payload.verdict]};
      }
    }
    // Validate the entire batch before moving the cursor. A caller may
    // inspect a copy of the audit, never mutate the saved prediction.
    previous={day:scope.day,beat:scope.beat,revision:scope.revision,recordedAt:scope.recordedAt};
    accepted=rows;
    bindings=origins;
    calls=next;
    const entries=[...calls.values()];
    return {...estimate(entries),entries:structuredClone(entries)};
  }
  return {advance};
}
