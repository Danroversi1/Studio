// Post-registration audit. All choice and trust estimates call the unchanged
// estimator with dated receipts. The pre-registered v13 files are read only.
import {strict as assert} from "node:assert";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {intuition,response,cues,type Tag} from "../lib/rehearsal/intuition";
import {arms,cases,parentKey,trial} from "../lib/rehearsal/hunch-study";
import {openSnapshot} from "../lib/rehearsal/story-snapshot";
import {checkedSnapshot,type Fact} from "../lib/rehearsal/story-records";

const root="benchmarks/learning-emergence-";
const {snapshot:parent}=JSON.parse(readFileSync(root+"v12b.snapshot.json","utf8"));
const parentView=openSnapshot(parent,parentKey);
const {fingerprint,...saved}=JSON.parse(readFileSync(root+"v13.paired.json","utf8"));
assert.equal(fingerprint,"28391bc30d191065a7bd8ecff9b0747baebab53b5f2c5bfb1a6923b1238295e1");
assert.equal(createHash("sha256").update(JSON.stringify(saved)).digest("hex"),fingerprint);
type Role=keyof typeof cases;
type Arm=keyof typeof arms;
const roles=Object.keys(cases) as Role[];
const conditions=Object.keys(arms) as Arm[];
type Options={stress:number;adapt?:boolean;amplify?:boolean;widen?:boolean;mask?:boolean;
  omit?:Set<number>;parentOnly?:boolean;reveal?:boolean;prefix?:number;};
const round=(n:number)=>Math.round(n*1e8)/1e8;
const avg=(a:number[])=>a.reduce((acc,n)=>acc+n,0)/a.length;
const score=(role:Role,index:number,config:Options)=>{
  const {reader,domain,history,probes}=cases[role];
  const facts:Fact[]=[],tags:Record<string,Tag>={};
  const stamp="2026-12-23T00:00:00Z";
  const pattern=(x:string,stress:number):Tag=>({kind:"pattern",domain,stress,
    features:Array.from(x,n=>cues[domain][Number(n)])});
  const add=(id:string,day:number,beat:number,tag:Tag,mask=false)=>{
    const meta={day,beat,revision:facts.length*2+1,recordedAt:stamp};
    const inherited=day<=18;
    facts.push({...meta,id,source:inherited?"emerged":"assumption",text:id,
      sourceRef:inherited?"608-B/"+(id==="answer"?"interview":"statement"):"v13/"+role+"/"+id,
      receipts:[{...meta,reader:mask?"withheld":reader,revision:meta.revision+1,permissions:[]}]});
    tags[id]=tag;
  };
  const outcome=(earlier:string,adverse:boolean):Tag=>({kind:"feedback",earlier,adverse,
    feeling:adverse?"unease":"relief"});
  const inherited=parentView.view(reader,parent.asOf).receipts;
  if(role==="Newscaster") {
    assert(inherited.some(r=>r.fact==="result"&&r.learned.day===13));
    assert(inherited.some(r=>r.fact==="sample"&&r.learned.day===18));
    add("statement",13,1,pattern("01",20));
    add("answer",18,1,outcome("statement",true),config.mask);
  }
  if(!config.parentOnly) history.forEach((x,i)=>{
    const day=20+2*i,id="prior-"+(i+1);
    add(id,day,0,pattern(x.slice(0,-1),20));
    if(x.slice(-1)!=="?") add("result-"+(i+1),day+1,0,outcome(id,x.endsWith("+")),
      config.mask||config.omit?.has(i+1));
  });
  const probe=probes[index];
  const later=config.reveal===true, time=config.prefix??(later?47:46);
  if(config.prefix===undefined) add("now",46,0,pattern(probe.slice(0,-1),config.stress));
  if(later) add("review-only",47,0,outcome("now",probe.endsWith("+")));
  // This fresh, unscored read just after the receipt exposes only updated
  // calibration. It is never fed back as a labeled example.
  if(later||config.prefix!==undefined) add("meter",time,3,pattern("0",20));
  const auditFrame={project:parent.project,branch:"audit-"+role+"-"+index,day:47,beat:4,
    revision:facts.length*2,recordedAt:stamp,reader:null};
  const frame=checkedSnapshot({...auditFrame,facts},auditFrame);
  const meter=later||config.prefix!==undefined;
  const result=intuition(frame,{...auditFrame,day:time,beat:meter?3:0,reader},tags,meter?"meter":"now",config);
  const {signal,audit:a}=result;
  return {id:index+1,adverse:probe.endsWith("+"),feeling:signal?.feeling??null,
    strength:signal?.strength??null,move:response(signal,.4),estimate:a.estimate,
    trust:a.trust,hits:a.hits,scored:a.scored,priorEpisodes:a.resolved,matchIds:a.matches.map(m=>m.cue)};
};
type Row=ReturnType<typeof score>;
function reliability(rows:Row[]) {
  return [0,1,2,3,4].map(k=>{
    const group=rows.filter(r=>Math.min(4,Math.floor(r.estimate*5))===k);
    return {lower:k/5,upper:(k+1)/5,count:group.length,unique:new Set(group.map(r=>r.id)).size,
      mean:group.length?round(avg(group.map(r=>r.estimate))):null,
      actual:group.length?round(avg(group.map(r=>Number(r.adverse)))):null};
  });
}
const brier=(rows:Row[])=>avg(rows.map(r=>(r.estimate-Number(r.adverse))**2));
function stats(rows:Row[]) {
  const n=rows.length,positive=rows.filter(r=>r.adverse).length,base=positive/n,ref=base*(1-base);
  const rates=(fn:(r:Row)=>boolean)=>{
    const selected=rows.filter(fn),hit=selected.filter(r=>r.adverse).length,fa=selected.length-hit;
    return {hit,fa,hitRate:round(hit/positive),falseAlarmRate:round(fa/(n-positive)),
      precision:selected.length?round(hit/selected.length):null};
  };
  return {n,positive,base,baseBrier:round(ref),brier:round(brier(rows)),skill:round(1-brier(rows)/ref),
    quiet:rows.filter(r=>r.feeling===null).length,alarm:rates(r=>r.feeling==="unease"),
    check:rates(r=>r.move==="check"),curve:reliability(rows)};
}
const strip=(r:Row)=>({strength:r.strength,feeling:r.feeling,move:r.move,trust:r.trust,matchIds:r.matchIds});
function audit(role:Role) {
  const {history,probes}=cases[role];
  const run=(opts:Options)=>probes.map((_,i)=>score(role,i,opts));
  const full=conditions.map(arm=>{
    const rows=run(arms[arm]);
    for(const [i,r] of rows.entries()){
      const frozen=trial(parent,role,i,arm);
      assert.deepEqual([r.move,r.estimate,r.feeling,r.strength,r.trust,r.matchIds],
        [frozen.move,frozen.audit.estimate,frozen.signal?.feeling??null,frozen.signal?.strength??null,
          frozen.audit.trust,frozen.audit.matches.map(m=>m.cue)]);
      assert.equal(r.estimate,saved.blocks.find((b:{role:string;arm:string})=>b.role===role&&b.arm===arm).rows[i].audit.estimate);
    }
    return {arm,stats:stats(rows),rows};
  });
  const training=[...(role==="Newscaster"?[18]:[]),...history.flatMap((x,i)=>x.endsWith("?")?[]:[21+i*2])].map(day=>{
    const prev=score(role,0,{stress:20,prefix:day-1}), next=score(role,0,{stress:20,prefix:day});
    return {day,scored:next.scored>prev.scored,result:next.scored===prev.scored?"no call":next.hits>prev.hits?"hit":"miss",
      hits:next.hits,calls:next.scored,before:prev.trust,after:next.trust};
  });
  const ablations=probes.map((_,i)=>{
    const low=full[0].rows[i],off=score(role,i,{stress:85,amplify:false,widen:false});
    assert.deepEqual(low,off);
    return {id:i+1,stress85CouplingOff:strip(off),stress85:strip(full[1].rows[i])};
  });
  const variants=(["normal","pressure"] as const).map(arm=>{
    const clean=run({...arms[arm],parentOnly:true});
    assert(clean.every(r=>r.feeling===null));
    const followUp=probes.map((_,i)=>{
      const previous=full.find(f=>f.arm===arm)!.rows[i];
      const after=score(role,i,{...arms[arm],reveal:true});
      assert.equal(after.scored,previous.scored+Number(previous.feeling!==null));
      return {id:i+1,signal:previous.feeling,adverse:previous.adverse,move:previous.move,
        day46:previous.trust,savedUpdate:false,hypotheticalDay47:after.trust};
    });
    const masks=Array.from({length:256},(_,seed)=>{
      const omit=new Set(history.flatMap((x,i)=>{
        const v=createHash("sha256").update(["v13-review",role,seed,i+1].join("|")).digest().readUInt32BE()/2**32;
        return v<.2 && !x.endsWith("?")?[i+1]:[];
      }));
      return {seed,omitted:[...omit],rows:run({...arms[arm],omit})};
    });
    const losses=masks.map(m=>brier(m.rows)).sort((a,b)=>a-b);
    return {arm,priorOnly:{calls:0,resolved:clean[0].priorEpisodes},followUp,
      seedSensitivity:{mean:round(avg(losses)),p05:round(losses[Math.ceil(.05*256)-1]),
        p95:round(losses[Math.ceil(.95*256)-1]),curve:reliability(masks.flatMap(m=>m.rows)),
        seeds:masks.map(m=>({id:m.seed,omitted:m.omitted,brier:round(brier(m.rows))}))}};
  });
  return {role,full,training,ablations,variants};
}
const exactRemoved=conditions.slice(0,4).map(arm=>({arm,...strip(score("Johnny",8,{...arms[arm],omit:new Set([7])}))}));
const example=score("Johnny",8,arms.normal);
const comparable=example.matchIds.map(id=>Number(id.split("-")[1]));
const subsets=Array.from({length:2**comparable.length},(_,mask)=>{
  const omit=new Set(comparable.filter((_,j)=>mask&(1<<j)));
  return {omitted:[...omit],...strip(score("Johnny",8,{stress:20,omit})),
    fixedTrust:strip(score("Johnny",8,{stress:20,omit,adapt:false}))};
});
const result={fingerprint,exactRemoved,subsets,people:roles.map(audit)};
console.log(JSON.stringify(result,null,2));
