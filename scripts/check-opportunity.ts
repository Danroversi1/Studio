// Offline measurement only. This classifier receives a single history after
// scoring. It is never a policy input and must never disclose the audit to cast.
// Dates are indices in the strictly ordered timeline for ONE incident.
// null means unknown. A recorded negative requires complete action coverage.
export type CheckRecord = {
  visibleAt:number|null;          // actor saw the alternative
  authorityAt:number|null;        // actor knew they could order it
  requestOpen:number|null;
  requestCloses:number|null;
  decisionAt:number;
  firstFeasibleResult:number|null; // earliest possible delivery for this offer
  independent:boolean|null;        // audit of upstream evidence, not team name
  provenanceKnownAt:number|null;   // actor saw the dependency graph
  actionLogComplete:boolean;
  proposedAt:number|null;
  filedAt:number|null;
  learnedResultAt:number|null;     // private delivery, never lab completion
};
const valid=(n:unknown)=>Number.isSafeInteger(n) && Number(n)>=0;
export function classifyCheck(check:CheckRecord) {
  const {visibleAt,authorityAt,requestOpen,requestCloses,decisionAt,firstFeasibleResult,
    independent,provenanceKnownAt,actionLogComplete,proposedAt,filedAt,learnedResultAt}=check;
  const times=[visibleAt,authorityAt,requestOpen,requestCloses,firstFeasibleResult,
    provenanceKnownAt,proposedAt,filedAt,learnedResultAt];
  if(!valid(decisionAt) || times.some(n=>n!==null&&!valid(n)) ||
     ![true,false,null].includes(independent) || typeof actionLogComplete!=="boolean" ||
     (requestOpen!==null && requestCloses!==null && requestOpen>requestCloses) ||
     (filedAt!==null && learnedResultAt!==null && filedAt>=learnedResultAt))
    throw Error("Invalid check timeline");
  const inTime=(n:number|null)=>n!==null && n<decisionAt;
  // Later events cannot make a result available, or prove it absent, at decision time.
  if(inTime(learnedResultAt)) return "result witnessed";
  if(inTime(filedAt)) return "filed without witnessed result at decision";
  if(inTime(proposedAt)) return "proposed without verified filing at decision";
  if(!actionLogComplete || visibleAt===null || authorityAt===null || requestOpen===null ||
      requestCloses===null || firstFeasibleResult===null || independent===null ||
      provenanceKnownAt===null) return "insufficient record";
  if(!independent) return "shared evidence";
  const open=Math.max(visibleAt,authorityAt,requestOpen,provenanceKnownAt);
  // The first feasible result must be computed from this exact opportunity,
  // including access, capacity and travel to the reader.
  if(open>=decisionAt || open>requestCloses || firstFeasibleResult>=decisionAt)
    return "window unavailable";
  if(firstFeasibleResult<=open) throw Error("Impossible delivery estimate");
  return "available independent check not pursued";
}
