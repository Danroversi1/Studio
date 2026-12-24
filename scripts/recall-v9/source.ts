// The typed producer is a controlled example. A text-only source has no path
// to pass an ID, actor, channel permission or tuple through its prose.
import {checkedSnapshot, observed, type Fact, type Scope} from "../../lib/rehearsal/story-records";
import {entries, type Registry, type Refusal} from "./registry";

type Interval = [number,number,number,number];
type Command = {id:string; actorId:string; operation:"inspect"|"occupy";
  objectId:string; window:Interval; asserted:boolean};
export type Record6 = {actor:string; action:string; object:string;
  interval:Interval; polarity:"positive"|"negative"; source:string};
const recordedAt = "2026-12-24T00:00:00.000001Z";
const earlier = (day:number, beat:number, d:number, b:number) => day<d || (day===d && beat<b);

// One opening registry per synthetic branch. A writer never replaces a
// historical rendering or resolves yesterday's unknown against tomorrow's list.
export function producer(project:string, branch:string, reader:string, opening:Registry) {
  const registry = structuredClone(opening);
  entries(registry.actors,true);
  entries(registry.objects,false);
  const facts: Fact[] = [];
  const source = (id:string) => JSON.stringify([project,branch,id]);
  function encode(c:Command):Record6|Refusal {
    const person = registry.actors.find(e => e.id===c.actorId);
    const item = registry.objects.find(e => e.id===c.objectId);
    if (!person || !item) return {unresolved:"source/unknown ID"};
    if (!["inspect","occupy"].includes(c.operation) || typeof c.asserted!=="boolean"
        || (c.operation==="occupy") !== /^room \d+$/i.test(item.name))
      return {unresolved:"source/invalid operation"};
    const w = c.window;
    if (!Array.isArray(w) || w.length!==4 || !Array.from(w).every(Number.isSafeInteger) ||
        w[0]<1 || w[1]<0 || w[1]>=1440 || w[3]<0 || w[3]>=1440 ||
        !earlier(...w) || earlier(8,0,w[2],w[3])) return {unresolved:"source/invalid clock"};
    return {actor:person.id, action:c.operation, object:item.id, interval:[...w],
      polarity:c.asserted ? "positive":"negative",source:source(c.id)};
  }
  return {
    write(c:Command, rendering:string) {
      if (typeof c.id!=="string" || !c.id.trim() || facts.some(x=>x.id===c.id) || !rendering.trim())
        throw Error("Missing or duplicate event");
      const i=facts.length+1;
      facts.push({id:c.id, source:"assumption", sourceRef:source(c.id),
        text:JSON.stringify({rendering, value:encode(c)}),
        day:8,beat:i,revision:i,recordedAt,
        receipts:[{day:9,beat:i,revision:1000+i,recordedAt,reader,permissions:[]}]});
    },
    read(cut:Scope & {reader:string}) {
      const snapshot={project,branch,reader:null,day:10,beat:1,revision:2000,recordedAt,facts};
      return observed(checkedSnapshot(snapshot,snapshot),cut)
        .filter(r => earlier(r.received.day,r.received.beat,cut.day,cut.beat))
        .map(row => {
          const payload:{rendering:string;value:Record6|Refusal}=JSON.parse(row.text);
          if ("source" in payload.value && payload.value.source!==row.sourceRef) throw Error("Source changed");
          return {...row,text:payload.rendering,value:payload.value};
        });
    }
  };
}

export const demo:Registry={
  actors:[{id:"01",name:"Lex Ortiz",aliases:["Lex"]},{id:"02",name:"Lex Grey",aliases:["Lex"]}],
  objects:[{id:"W",name:"silver pocket watch",aliases:["timepiece"]},
    {id:"R",name:"silver ring",aliases:[]},{id:"X",name:"room 22",aliases:["22"]}]
};
export const cut={project:"lab",branch:"demo",reader:"narrator",day:10,beat:1};

export function structuredExamples() {
  const store=producer("lab","demo","narrator",demo);
  const rows:[string,string,Command["operation"],string,Interval,boolean,string][]=[
    ["A","01","inspect","W",[1,0,2,0],true,"Lex looked it over."],
    ["B","02","inspect","R",[2,720,2,1080],false,"Lex didn’t."],
    ["C","02","occupy","X",[4,659,4,660],true,"Lex was there."],
    ["D","01","occupy","X",[5,1080,6,0],false,"Lex wasn’t there."],
    ["E","01","inspect","?",[1,0,2,0],true,"Lex Ortiz inspected the silver ring on Monday."],
    ["F","02","inspect","W",[7,0,9,0],true,"Lex Grey inspected the silver pocket watch on Monday."],
    ["G","01","occupy","W",[3,0,4,0],true,"Lex Ortiz was in room 22 on Monday."],
    ["H","99","inspect","R",[3,0,4,0],true,"Lex Grey inspected the silver ring on Monday."]
  ];
  for(const [id,actorId,operation,objectId,window,asserted,words] of rows)
    store.write({id,actorId,operation,objectId,window,asserted},words);
  const gold:Record<string,Record6|Refusal>={
    A:{actor:"01",object:"W",action:"inspect",interval:[1,0,2,0],polarity:"positive",source:'["lab","demo","A"]'},
    B:{actor:"02",object:"R",action:"inspect",interval:[2,720,2,1080],polarity:"negative",source:'["lab","demo","B"]'},
    C:{actor:"02",object:"X",action:"occupy",interval:[4,659,4,660],polarity:"positive",source:'["lab","demo","C"]'},
    D:{actor:"01",object:"X",action:"occupy",interval:[5,1080,6,0],polarity:"negative",source:'["lab","demo","D"]'},
    E:{unresolved:"foreign object"},F:{unresolved:"future"},G:{unresolved:"wrong relation"},H:{unresolved:"foreign actor"}
  };
  return store.read(cut).map(r=>({id:r.id,prediction:r.value,gold:gold[r.id]}));
}
