// Offline v12b. A new time-ordered story; no private cast data or release policy.
import { isDeepStrictEqual as same } from "node:util";
import { storyTime, preflight, type Moment } from "./story-time";
import { draft, fields, relevance, type Field } from "./uncertainty";

type Topic = "sample" | "reach";
const topics: Topic[] = ["sample", "reach"];
const authorities = ["investigator", "company"];
const team = ["safety", "science", "chair"];
const speakers = ["peer", "news", "public"];
const round = (n:number) => Math.round(n * 1e6) / 1e6;
export type Setting = {
  cost: number; audience: number; urgent: boolean; peer: boolean;
  qa: boolean; airtime: number;
};
type Controls = { withhold?: boolean; missing?: string; noStatement?: boolean; noDelivery?: boolean };
const seq = [
  ["release-R17",0,0], ["crash-608",4,0], ["reconstruction",10,0], ["logs",11,0],
  ["safety-note",12,0], ["science-note",12,1], ["review",13,0], ["statement",13,1],
  ["critique",14,0], ["question",18,0], ["interview",18,1],
] as const;

export const context = (c:Setting) => ({ project:"fiction-608", branch:JSON.stringify(
  [c.cost,c.audience,c.urgent,c.peer,c.qa,c.airtime]) });
export function calendar(c:Setting):Moment[] {
  return seq.map(([id,day,beat],i) => ({...context(c),id,day,beat,
    needs:i ? [{...context(c),id:seq[i-1][0]}] : []}));
}
// The crash and historic decision are immutable premises, not new decisions.
export function checkCalendar(c:Setting, plan:Moment[]) {
  preflight(context(c),plan);
  if (!same(plan,calendar(c))) throw Error("Changed story anchors or prerequisites");
}

function select(choices: { topic: Topic; net:number }[]) {
  const ranked = [...choices].sort((a,b) => b.net-a.net);
  const margin = ranked.length ? round(Math.abs(ranked[0].net - Math.max(0,ranked[1]?.net ?? 0))) : 1;
  return { choices, chosen:ranked[0]?.net > 0 ? ranked[0].topic : null, margin };
}
// A question names a gap. No function here receives the private answer.
export function questions(known: Field[], who:"news"|"peer", c:Setting, prompt:Topic|null) {
  const gaps = known.includes("result") ? topics.filter(t => !known.includes(t)) : [];
  return select(gaps.map(topic => {
    const own = relevance[who][topic];
    const value = who === "peer" ? own : own*(1-c.audience)+relevance.public[topic]*c.audience;
    const cost = who === "peer" ? c.cost : c.airtime;
    return { topic, net:round(value-cost+(who === "news" && prompt === topic ? .20 : 0)) };
  }));
}

export function postCrash(c:Setting, control:Controls = {}) {
  if (![c.cost,c.audience,c.airtime].every(n => n>=0 && n<=1)) throw Error("Invalid costs");
  const plan = calendar(c);
  checkCalendar(c,plan);
  const source = { ...context(c), id:"logs" };
  const ledger = storyTime<Field>(context(c),plan,
    {result:source,sample:source,reach:source,confidence:source},team,authorities);
  const { enter } = ledger;
  // Do not import any release opening, decision, pressure calendar or future
  // fact into the episode's opening. The crash does not establish its cause.
  const before = enter("release-R17").knows("chair");
  enter("crash-608");
  enter("reconstruction");
  enter("logs").witness("safety",fields);
  const first = enter("safety-note");
  const safety = draft("safety","science",first.knows("safety"),c);
  if (!control.noDelivery) first.deliver("safety","science",safety.sent);
  const second = enter("science-note");
  const science = draft("science","chair",second.knows("science"),c);
  second.deliver("science","chair",science.sent);
  const review = enter("review");
  const chair = draft("chair","news",review.knows("chair"),c);
  // Fictional investigator and employer allow lists are specific to speaker
  // and channel. No permission to interpret the accident or discuss cause.
  const facts:Field[] = ["result","sample","reach"];
  for (const authority of authorities) {
    if (control.missing === authority) continue;
    review.authorize({ authority,speaker:"chair",channel:"statement",
      facts:control.noStatement ? [] : facts.filter(f=>review.knows("chair").includes(f)) });
    review.authorize({ authority,speaker:"safety",channel:"interview",
      facts:c.qa ? facts : ["result"] });
  }
  const releaseNote = enter("statement");
  const approved = chair.sent.filter(f => releaseNote.permitted("chair").includes(f));
  const statement = approved.includes("result") ? approved : [];
  releaseNote.publish("chair",speakers,statement);
  const outside = enter("critique");
  const peerChoice = c.peer ? questions(outside.knows("peer"),"peer",c,null) : null;
  const prompt = control.withhold ? null : peerChoice?.chosen ?? null;
  const newsroom = enter("question");
  const reporter = questions(newsroom.knows("news"),"news",c,prompt);
  const ask = reporter.chosen;
  const onAir = enter("interview");
  const maySay = onAir.permitted("safety");
  const answer = ask && maySay.includes(ask) ? ask : null;
  onAir.publish("safety",speakers,answer ? [answer] : []);
  const audience = onAir.knows("public");
  const status = !statement.length ? "no-statement" : !ask ? "no-question"
    : !answer ? "withheld" : "answered";
  const stable = [safety,science,chair].every(d=>d.reasons.every(r=>Math.abs(r.net)>=.01)) &&
    reporter.margin >= .01 && (!peerChoice || peerChoice.margin >= .01);
  return {before,safety,science,chair,statement,peerChoice,prompt,reporter,ask,maySay,
    answer,status,audience,stable,ledger:ledger.audit()};
}

export const grid = [.5,.3,.4,.6,.7,.8].flatMap(cost => [.5,.25,.75].map(audience => ({cost,audience})));
export function study() {
  const blocks = [.5,.7,.9].flatMap(airtime=>[false,true].flatMap(urgent=>[true,false].map(qa=>{
    const rows = grid.map(pair=>{
      const c = {...pair,urgent,qa,airtime,peer:true};
      const plain = postCrash({...c,peer:false}), peer = postCrash(c);
      const held = postCrash(c,{withhold:true});
      if (!same(plain.statement,peer.statement) || !same(plain.reporter,held.reporter) ||
          !same(plain.audience,held.audience) || !same(plain.answer,held.answer))
        throw Error("Unmatched tip control");
      for (const missing of authorities) {
        const blocked = postCrash(c,{missing});
        if (blocked.statement.length || blocked.audience.length || blocked.ask) throw Error("Clearance leak");
      }
      if (postCrash(c,{noDelivery:true}).audience.length || plain.before.length || peer.before.length)
        throw Error("Knowledge leak");
      const gained = peer.audience.filter(f=>!plain.audience.includes(f));
      const lost = plain.audience.filter(f=>!peer.audience.includes(f));
      const changed = peer.ask !== plain.ask;
      const robust = changed && gained.length>0 && !lost.length && plain.stable && peer.stable;
      const view = (p:typeof plain) => ({ask:p.ask,answer:p.answer,status:p.status,
        audience:p.audience,stable:p.stable,margin:p.reporter.margin});
      return { ...pair, statement:plain.statement, prompt:peer.prompt,
        plain:view(plain),peer:view(peer),changed,gained,lost,robust };
    });
    const count = (p:(r:typeof rows[number])=>boolean) => rows.filter(p).length;
    const summary = {
      statements:count(r=>!!r.statement.length), gap:count(r=>r.statement.includes("result") && !r.statement.includes("sample")),
      flagged:count(r=>r.prompt==="sample"),independent:count(r=>r.plain.ask==="sample"),
      withPeer:count(r=>r.peer.ask==="sample"), changed:count(r=>r.changed),
      answeredPlain:count(r=>r.plain.answer==="sample"),answeredPeer:count(r=>r.peer.answer==="sample"),
      extraSample:count(r=>r.gained.includes("sample")), robustExtraSample:count(r=>r.robust && r.gained.includes("sample")),
      displaced:count(r=>!!r.lost.length), allRobustGains:count(r=>r.robust),
    };
    return {airtime,urgent,qa,summary,rows};
  })));
  return { blocks, primary: [false,true].flatMap(urgent=>[false,true].flatMap(peer=>[true,false].map(qa=>{
    const setting = {...grid[0],airtime:.5,urgent,peer,qa};
    return {setting,path:postCrash(setting)};
  }))) };
}
