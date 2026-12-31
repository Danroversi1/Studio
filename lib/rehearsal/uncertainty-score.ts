import { isDeepStrictEqual as same } from "node:util";
import { fields, limits, release, trace, type Field, type Reading, type Setup } from "./uncertainty";

export const grid = [.50,.30,.40,.60,.70,.80].flatMap(cost =>
  [.50,.25,.75].map(audience => ({cost, audience})));
export const arms = [false,true].flatMap(urgent => [false,true].map(peer => ({urgent,peer})));
const distinct = (a: Field[], b: Field[]) => !same(a,b);
const carries = (a: Field[]) => a.includes("result");
const missing = (a: Field[]) => limits.filter(f => !a.includes(f)).length;
const stable = (path: ReturnType<typeof trace>, n = 4) =>
  path.hops.slice(0,n).every(h => h.reasons.every(r => Math.abs(r.net) >= .01));

function check(path: ReturnType<typeof trace>) {
  let prior = fields;
  for (const h of path.hops) {
    if (!same(prior,h.known) || h.sent.some(f => !h.known.includes(f)) || !same(h.sent,h.received))
      throw Error("Broken chain of evidence");
    prior = h.received;
  }
}

export function score(setup: Setup, c: Reading) {
  const path = trace(c), absent = trace({...c,peer:false}), noQuestion = trace(c,{noQuestion:true});
  check(path);
  if (!same(absent.hops,noQuestion.hops)) throw Error("Peer availability leaked");
  if (!same(trace({...c,cost:0}).audience, fields)) throw Error("Loss with free communication");
  const atChair = carries(path.chair), atPublic = carries(path.audience);
  const outputs = path.hops.map(h => h.received);
  const compare = (other: ReturnType<typeof trace>, conservative = false) => {
    let changed = 0, strict = 0, sameJudgment = true, eligible = 0;
    for (let index=0; index<64; index++) {
      const a = release(setup,path.chair,c.urgent,index,conservative);
      const b = release(setup,other.chair,c.urgent,index,conservative);
      if (a.draw !== b.draw || a.feasibility !== b.feasibility) throw Error("Unmatched review");
      if (a.risk !== b.risk) sameJudgment = false;
      const guarded = !a.explore && !b.explore && a.margin >= .01 && b.margin >= .01 &&
        stable(path,2) && stable(other,2);
      if (guarded) eligible++;
      if (a.action !== b.action) {
        changed++;
        if (guarded) strict++;
      }
    }
    return { sameJudgment, eligible, changed, strict };
  };
  const restored = path.hops.flatMap((h,i) => {
    if (!h.omitted.length) return [];
    const replay = trace(c,{restore:i});
    check(replay);
    if (!same(replay.hops.slice(0,i),path.hops.slice(0,i))) throw Error("History changed");
    const executive = compare(replay);
    const cautious = compare(replay,true);
    if (!cautious.sameJudgment || cautious.changed) throw Error("Missing-field sensitivity failed");
    return [{ at: h.from, fields:h.omitted, chair:replay.chair, audience:replay.audience, executive }];
  });
  const decision = release(setup,path.chair,c.urgent,0);
  return {
    c, outputs, atChair, atPublic, decision, stable:stable(path), question:path.question,
    peerChangedDraft: distinct(path.hops[0].sent,absent.hops[0].sent),
    peerChangedChair: distinct(path.chair,absent.chair),
    peerChangedAudience: distinct(path.audience,absent.audience),
    peerPreserved: atPublic && carries(absent.audience) && missing(path.audience) < missing(absent.audience)
      && stable(path) && stable(absent),
    peerDecision: compare(absent), restored,
    totalLoss: atPublic && missing(path.audience) === limits.length,
    multipleHops: atPublic && path.hops.filter(h => h.omitted.length > 0).length > 1,
  };
}

export function runStudy(setup: Setup) {
  const blocks = arms.map(arm => {
    const rows = grid.map(cell => score(setup,{...cell,...arm}));
    const count = (predicate: (row: typeof rows[number]) => boolean) => rows.filter(predicate).length;
    return { arm, summary: {
      profiles: rows.length,
      atChair: count(r=>r.atChair), atPublic:count(r=>r.atPublic),
      intact:count(r=>r.atPublic && !missing(r.outputs[3])),
      someLoss:count(r=>r.atPublic && !!missing(r.outputs[3])),
      allLost:count(r=>r.totalLoss), multipleHops:count(r=>r.multipleHops),
      peerQuestions:count(r=>!!r.question), peerChangedDraft:count(r=>r.peerChangedDraft),
      peerChangedChair:count(r=>r.peerChangedChair), peerChangedAudience:count(r=>r.peerChangedAudience),
      peerPreserved:count(r=>r.peerPreserved), peerDecisions:count(r=>r.peerDecision.strict>0),
      restoredRisk:count(r=>r.restored.some(x=>!x.executive.sameJudgment)),
      restoredChoice:count(r=>r.restored.some(x=>x.executive.changed>0)),
      strictChoice:count(r=>r.restored.some(x=>x.executive.strict>0)),
    }, primary:trace(rows[0].c), rows };
  });
  const pressure = [false,true].map(peer=>{
    const ordinary = blocks.find(b=>!b.arm.urgent && b.arm.peer===peer)!.rows;
    const urgent = blocks.find(b=>b.arm.urgent && b.arm.peer===peer)!.rows;
    const outcomes = urgent.map((r,i)=>{
      const before = ordinary[i];
      if (!before.atPublic || !r.atPublic) return "interrupted";
      if (!before.stable || !r.stable) return "fragile";
      const difference = missing(r.outputs[3])-missing(before.outputs[3]);
      return difference>0 ? "moreMissing" : difference<0 ? "fewerMissing" : "sameCount";
    });
    const n = (s:string) => outcomes.filter(o=>o===s).length;
    return {peer,moreMissing:n("moreMissing"),fewerMissing:n("fewerMissing"),sameCount:n("sameCount"),
      interrupted:n("interrupted"),fragile:n("fragile")};
  });
  return { blocks, pressure };
}
