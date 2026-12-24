// Offline evaluation only. The reference collection contains synthetic
// individual receipts, never canon or an unfiltered policy-facing memory.
import {checkedSnapshot,observed,type Recorded,type Snapshot} from "../lib/rehearsal/story-records";
import {checkArchive} from "./witnessed-hunches";

export type Reader = Recorded & {project:string;branch:string;reader:string};
export type Encoder=(words:readonly string[])=>number[]|null;
export type Ranking="lexical"|"embedding"|"combined";
const stops=new Set(("a an and are as at be been by can could did do does for from had has have he her his how i "+
  "in is it its of on or our she that the their they this to was were what when where which who why will with would").split(" "));
function tokens(s:string) {
  return [...new Set((s.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]).filter(w=>!stops.has(w)))];
}
function cosine(a:number[]|null,b:number[]|null) {
  if(a===null || b===null) return 0;
  if(!a.length || a.length!==b.length || !a.every(Number.isFinite) || !b.every(Number.isFinite))
    throw Error("Invalid local vectors");
  const denom=Math.hypot(...a)*Math.hypot(...b);
  return denom===0 ? 0 : a.reduce((n,x,i)=>n+x*b[i],0)/denom;
}
const earlier=(at:{day:number;beat:number},cut:Reader)=>at.day<cut.day ||
    (at.day===cut.day && at.beat<cut.beat);
const name=(x:unknown)=>typeof x==="string" && x.trim()!=="" && x.trim()===x;

// A mixed fixture lets the evaluator plant ineligible records. Only the
// point-in-time private projection reaches tokenisation and embedding.
export function retrieve(input:unknown,cut:Reader,query:string,ranking:Ranking,encode:Encoder) {
  if(![cut.project,cut.branch,cut.reader,cut.recordedAt,query].every(name) || cut.branch==="canon" ||
     !Number.isSafeInteger(cut.revision) || !["lexical","embedding","combined"].includes(ranking))
    throw Error("Unpinned question");
  const s=input as Snapshot;
  if(!s || (s.reader!==null && s.reader!==cut.reader)) throw Error("Wrong observer");
  const archive=checkedSnapshot(input,{project:cut.project,branch:cut.branch,reader:s.reader,day:s.day,beat:s.beat});
  const seen=observed(archive,cut).filter(x=>earlier(x.received,cut) && x.sourceRef.startsWith("recall-v1/"));
  const allowed=new Set(seen.map(x=>x.id));
  const rows=archive.facts.filter(f=>allowed.has(f.id));
  checkArchive(rows);
  if(rows.some(f=>f.source!=="assumption" || f.sourceRef!=="recall-v1/"+f.id ||
     f.receipts[0].reader!==cut.reader)) throw Error("Invalid synthetic receipt");
  const q=tokens(query);
  const v=ranking==="lexical" ? null : encode(q);
  const results=[];
  for(const item of seen) {
    const data=JSON.parse(item.text);
    if(!data || !name(data.words) || Object.keys(data).length!==2 ||
       !Number.isFinite(data.importance) || data.importance<0 || data.importance>1)
      throw Error("Unexpected memory fields");
    const words=tokens(data.words);
    const rel=ranking==="lexical" ? q.filter(w=>words.includes(w)).length/Math.max(1,new Set([...q,...words]).size)
      : cosine(v,encode(words));
    // Age and importance may reorder candidates, never revive a non-match.
    if(ranking==="lexical" ? rel<=0 : rel<.45) continue;
    const recency=Math.pow(.5,(cut.day-item.received.day)/7);
    const score=ranking==="combined" ? .8*rel+.1*recency+.1*data.importance : rel;
    results.push({id:item.id,score});
  }
  results.sort((a,b)=>b.score-a.score || (a.id<b.id?-1:a.id>b.id?1:0));
  return {ranked:results.slice(0,3).map(r=>r.id),eligible:[...allowed].sort()};
}

export type AuditRow={gold:string|null;ranked:string[];eligible:string[];permitted:string[]};
// Labels and the independently enumerated visibility oracle stay outside
// retrieval. Even a filtered-out but pre-ranked hidden candidate is a failure.
export function summarize(rows:AuditRow[],k:1|3) {
  let positives=0,hits=0,returned=0,unanswered=0,skips=0,leaks=0,omitted=0;
  for(const {gold,ranked,eligible,permitted} of rows) {
    const legal=new Set(permitted);
    if(legal.size!==permitted.length || (gold!==null && !legal.has(gold)) ||
        new Set(ranked).size!==ranked.length || new Set(eligible).size!==eligible.length)
      throw Error("Invalid reference case");
    const hidden=[...new Set([...eligible,...ranked])].filter(id=>!legal.has(id));
    leaks+=hidden.length;
    omitted+=permitted.filter(id=>!eligible.includes(id)).length;
    if(ranked.some(id=>!eligible.includes(id))) throw Error("Unscreened result");
    const top=ranked.slice(0,k);
    returned+=top.length;
    if(gold===null) skips+=Number(!top.length);
    else {
      positives++;
      hits+=Number(top.includes(gold));
      unanswered+=Number(!top.length);
    }
  }
  if(leaks || omitted) throw Error("Invalid visibility: "+leaks+" leaked, "+omitted+" omitted");
  const rate=(a:number,b:number)=>b?Number((a/b).toFixed(4)):null;
  return {k,positives,negatives:rows.length-positives,hits,returned,
    recall:rate(hits,positives),precision:rate(hits,returned),
    abstainWhenAnswerable:rate(unanswered,positives),abstainWhenEmpty:rate(skips,rows.length-positives),
    leaked:leaks,omitted};
}
