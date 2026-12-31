// A private nonparametric estimate. The policy consumes a feeling and a
// strength, never the matched memories, the outcome label or another mind.
import { observed, type Scope, type Snapshot } from "./story-records";
export const cues = {
  evaluation:["uniform","repeated","same-input","independent","split","missing-control"],
  commitment:["conditional","changed-time","no-time","confirmed","specific","interrupted"],
  interview:["aggregate","scope-missing","verb-shift","pause","specific","direct"],
} as const;
export type Domain = keyof typeof cues;
export type Tag = { kind:"pattern";domain:Domain; features:string[]; stress:number }
  | {kind:"feedback"; earlier:string; adverse:boolean; feeling:"unease"|"relief"};
export type Tags = Readonly<Record<string,Tag>>;
export type Signal = {feeling:"unease"|"trust";strength:number};
type Seen = ReturnType<typeof observed>[number];
type Pattern = Seen & Extract<Tag,{kind:"pattern"}>;
type Resolved = {cue:Pattern; resolution:Seen; adverse:boolean; feeling:string};
const round = (x:number) => Math.round(x*1e6)/1e6;
const before = (a:Seen,b:Seen) => a.received.day < b.received.day ||
  (a.received.day===b.received.day && a.received.beat<b.received.beat);
const order = (a:Seen,b:Seen) => a.received.day-b.received.day || a.received.beat-b.received.beat || a.id.localeCompare(b.id);
function estimate(what:Pattern, prior:Resolved[], hot:boolean) {
  const matches=prior.filter(p=>p.cue.domain===what.domain && before(p.resolution,what)).map(p=>{
    const common=p.cue.features.filter(f=>what.features.includes(f)).length;
    const sim=common/new Set([...what.features,...p.cue.features]).size;
    return { p,sim };
  }).filter(m=>m.sim>=(hot?.2:.5)).sort((a,b)=>b.sim-a.sim || order(b.p.resolution,a.p.resolution)).slice(0,5);
  const weight = matches.reduce((n,m)=>n+m.sim,0);
  // Symmetric pseudo-counts pull small samples toward uncertainty.
  const p = (1+matches.reduce((n,m)=>n+(m.p.adverse?m.sim:0),0))/(2+weight);
  return {matches, p,active:matches.length>=2 && Math.abs(p-.5)>.05};
}

export function intuition(snapshot:Snapshot, scope:Scope & {reader:string}, tags:Tags, current:string,
  options:{adapt?:boolean;widen?:boolean;amplify?:boolean}={}) {
  const seen=observed(snapshot,scope).sort(order);
  const patterns=new Map<string,Pattern>();
  const resolved=new Map<string,Resolved>();
  for(const item of seen) {
    const tag=Object.hasOwn(tags,item.id) ? tags[item.id] : undefined;
    if(!tag) continue;
    if(tag.kind==="pattern") {
      if (!Object.hasOwn(cues,tag.domain) || !tag.features.length ||
          new Set(tag.features).size!==tag.features.length ||
          tag.features.some(f=>!(cues[tag.domain] as readonly string[]).includes(f)) ||
          !Number.isFinite(tag.stress) || Math.abs(tag.stress)>100) throw Error("Invalid observation tags");
      patterns.set(item.id,{...item,...tag});
    } else {
      const cue=patterns.get(tag.earlier);
      // Unattributed or simultaneous resolution cannot enter an estimate.
      if (!cue || !before(cue,item) || typeof tag.adverse!=="boolean") continue;
      if(resolved.has(cue.id)) throw Error("Conflicting feedback");
      resolved.set(cue.id,{cue,resolution:item,adverse:tag.adverse,feeling:tag.feeling});
    }
  }
  const now=patterns.get(current);
  if(!now || now.received.day!==scope.day || now.received.beat!==scope.beat)
    throw Error("No personal observation at this beat");
  const history=[...resolved.values()].filter(m=>m.cue.domain===now.domain && before(m.resolution,now));
  // Reconstruct each past estimate from what was already resolved by that
  // cue. Feedback that arrived later cannot rewrite a prior prediction.
  let hits=0,total=0;
  const width=(s:number)=>options.widen!==false && s>=70;
  for(const h of history) {
    const guess=estimate(h.cue,history,width(h.cue.stress));
    if(!guess.active) continue;
    total++;
    if((guess.p>.5)===h.adverse) hits++;
  }
  const trust=options.adapt===false ? .5 : Math.max(.3,Math.min(.7,(2+hits)/(4+total)));
  const {matches,p,active}=estimate(now,history,width(now.stress));
  const gain = now.stress>=70 && options.amplify!==false ? 1.25 : 1;
  const strength = round(Math.min(.95,Math.abs(2*p-1)*(.5+trust)*gain));
  const signal:Signal|null=active?{feeling:p>.5?"unease":"trust",strength}:null;
  const audit={reader:scope.reader,branch:scope.branch,domain:now.domain,current,trust:round(trust),
    drift:round(trust-.5),resolved:history.length,scored:total,hits,
    prior:.5,estimate:active?round(.5+(p>.5?1:-1)*strength*.5):.5,
    matches:matches.map(({p,sim})=>({cue:p.cue.id,outcome:p.resolution.id,
      observed:p.cue.received,learned:p.resolution.received,source:p.resolution.source,
      sourceRef:p.resolution.sourceRef,feeling:p.feeling,similarity:round(sim)}))};
  return {signal,audit};
}

// 'act' is a reversible precaution or continuing the current course.
// It does not authorize an accusation, disclosure or any external action.
export function response(signal:Signal|null, inquiryCost:number) {
  if(!Number.isFinite(inquiryCost) || inquiryCost<0 || inquiryCost>1) throw Error("Invalid cost");
  if(!signal || signal.strength<.2) return "dismiss";
  if(signal.feeling==="unease" && signal.strength>=inquiryCost) return "check";
  return signal.strength>=.45 ? "act" : "dismiss";
}
