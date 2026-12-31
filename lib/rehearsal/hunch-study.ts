import {isDeepStrictEqual as same} from "node:util";
import {openSnapshot,type StorySnapshot} from "./story-snapshot";
import {checkedSnapshot,type Fact,type Receipt} from "./story-records";
import {cues,intuition,response,type Domain,type Tag} from "./intuition";

type Role = "Johnny"|"Marie"|"Newscaster";
type Case = {domain:Domain;reader:string;history:string[];probes:string[]};
// Feature indexes refer to the domain vocabulary in intuition.ts. + and -
// are fictional, withheld outcome labels. ? is deliberately unresolved.
export const cases: Record<Role,Case> = {
  Johnny:{domain:"evaluation",reader:"safety",
    history:["012+","01+","34-","025+","34-","012+","134-","01-","015+","345-","012+","03?"],
    probes:["012+","01-","34-","025+","03-","015+","45-","12+","134+","5-"]},
  Marie:{domain:"commitment",reader:"marie",
    history:["02+","015+","34-","02+","34-","025+","15-","345-","02+","03?"],
    probes:["02+","015-","34-","025+","035-","15+","45-","12+","345-","5-"]},
  Newscaster:{domain:"interview",reader:"news",
    history:["01+","23-","45-","012+","345-","01-","13+","03?"],
    probes:["01+","013-","23+","45-","03-","012+","134-","123+","35-","2-"]},
};
export const arms = {
  normal:{stress:20}, pressure:{stress:85}, loudOnly:{stress:85,widen:false},
  broadOnly:{stress:85,amplify:false}, fixedTrust:{stress:20,adapt:false},
  noFeedback:{stress:20,mask:true},
} as const;
type Arm=keyof typeof arms;
const round=(v:number)=>Math.round(v*1e5)/1e5;
export const parentKey={project:"fiction-608",branch:"[0.5,0.5,true,true,true,0.5]",
  hash:"def5c5b7909a5117643b358d03c59137f1774ea971dac039dfa1afa0ba63ece4",kind:"counterfactual"} as const;
export function trial(parent:StorySnapshot, role:Role, index:number, arm:Arm) {
  const {reader,domain,history,probes}=cases[role];
  const inherited=openSnapshot(parent,parentKey).view(reader,parent.asOf).receipts;
  const branch="608-B-v13-"+role+"-"+(index+1)+"-"+arm;
  const mode=arms[arm];
  const tags:Record<string,Tag>={}, facts:Fact[]=[];
  const recordedAt="2026-12-23T00:00:00Z"; // Registration batch, not a claim of exact clock time.
  const pattern=(code:string,stress:number):Tag=>({kind:"pattern",domain,stress,
    features:code.split("").map(x=>cues[domain][Number(x)])});
  const add=(id:string,day:number,beat:number,tag:Tag,sourceRef:string,source:"assumption"|"emerged"="assumption")=>{
    const meta={revision:facts.length*2+1,recordedAt,day,beat};
    const blocked="mask" in mode && tag.kind==="feedback";
    const receipt:Receipt={...meta,revision:meta.revision+1,reader:blocked?"withheld":reader,permissions:[]};
    tags[id]=tag;
    facts.push({...meta,id,sourceRef,source,text:id,receipts:[receipt]});
  };
  // Only the newsroom had both an initial incomplete public account and
  // the later method answer as a pair. There is no lab outcome or family
  // event implied by an interview. Verify both receipts, never guess.
  if(role==="Newscaster") {
    if(!inherited.some(r=>r.fact==="result" && r.learned.day===13) ||
       inherited.some(r=>r.fact==="sample" && r.learned.day<=13) ||
       !inherited.some(r=>r.fact==="sample" && r.learned.day===18)) throw Error("Missing parent receipt");
    add("statement",13,1,pattern("01",20),"608-B/statement","emerged");
    add("answer",18,1,{kind:"feedback",earlier:"statement",adverse:true,feeling:"unease"},"608-B/interview","emerged");
  }
  history.forEach((item,i)=>{
    const id="prior-"+(i+1),day=20+i*2, adverse=item.endsWith("+");
    add(id,day,0,pattern(item.slice(0,-1),20),"v13/"+role+"/"+id);
    if(!item.endsWith("?")) add("result-"+(i+1),day+1,0,
      {kind:"feedback",earlier:id,adverse,feeling:adverse?"unease":"relief"},"v13/"+role+"/result-"+(i+1));
  });
  const observable=probes[index].slice(0,-1);
  add("now",46,0,pattern(observable,mode.stress),"v13/probe-"+(index+1));
  const frame={project:parent.project,branch,day:46,beat:0,reader:null,recordedAt,revision:2*facts.length};
  const record=checkedSnapshot({...frame,facts},frame);
  const {signal,audit}=intuition(record,{...frame,reader},tags,"now",{
    adapt:!("adapt" in mode),amplify:!("amplify" in mode),widen:!("widen" in mode)});
  // Neither the following decision nor the signal receives the scoring key.
  const move=response(signal,.4);
  return {signal,move,audit};
}
export function runHunchStudy(parent:StorySnapshot) {
  const blocks=(Object.keys(cases) as Role[]).flatMap(role=>(Object.keys(arms) as Arm[]).map(arm=>{
    const rows=cases[role].probes.map((probe,i)=>{
      const {signal,move,audit}=trial(parent,role,i,arm);
      const adverse=probe.endsWith("+");
      const correct=signal?(signal.feeling==="unease")===adverse:null;
      const loss=(audit.estimate-Number(adverse))**2;
      if(arm==="noFeedback" && (signal || audit.trust!==.5 || audit.matches.length)) throw Error("Hidden history");
      if(arm==="loudOnly" && signal?.feeling!==trial(parent,role,i,"normal").signal?.feeling)
        throw Error("Amplification changed direction");
      if(signal && !same(Object.keys(signal).sort(),["feeling","strength"])) throw Error("Leaked trace");
      return {id:i+1,features:probe.slice(0,-1).split("").map(x=>cues[cases[role].domain][Number(x)]),
        signal,move,adverse,correct,loss:round(loss),audit};
    });
    const count=(f:(r:typeof rows[number])=>boolean)=>rows.filter(f).length;
    const calls=count(r=>!!r.signal), right=count(r=>r.correct===true);
    return {role,arm,summary:{probes:rows.length,calls,right,wrong:calls-right,quiet:rows.length-calls,
      falseAlarms:count(r=>!!r.signal && !r.adverse && !r.correct),
      misses:count(r=>!!r.signal && r.adverse && !r.correct),
      checks:count(r=>r.move==="check"),act:count(r=>r.move==="act"),dismiss:count(r=>r.move==="dismiss"),
      brier:round(rows.reduce((n,r)=>n+r.loss,0)/rows.length),
      trust:rows[0].audit.trust,drift:rows[0].audit.drift,calibratedOn:rows[0].audit.scored},rows};
  }));
  return {parent:"608-B",asOf:46,blocks};
}
