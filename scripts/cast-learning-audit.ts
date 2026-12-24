// Offline, director-only evidence accounting. An actor can take any of these
// roles. Never feed this cross-cast report back into a character's policy.
import {isDeepStrictEqual as same} from "node:util";
import {witnessed,type Evening} from "../lib/rehearsal/evening-evidence";
import type {Booking} from "../lib/rehearsal/intention-book";
import type {Recorded,Snapshot} from "../lib/rehearsal/story-records";
import {witnessLedger,type Domain} from "./witnessed-hunches";

type History = {project:string;branch:string};
type Expected = History & Recorded & {actors:readonly string[]};
const domains = ["evaluation","commitment","interview"] as const satisfies readonly Domain[];

// Inputs are private, individually cut snapshots from the same verified history.
// Missing input differs from a reader with a valid but empty observation log.
export function castLearningAudit(cut:Expected,inputs:readonly Snapshot[]) {
  const roster=new Set(cut.actors);
  if (!roster.size || roster.size!==cut.actors.length ||
      cut.actors.some(id=>!id || id!==id.trim())) throw Error("Invalid actor roster");
  const privateViews=new Map<string,Snapshot>();
  for (const view of inputs) {
    const reader=view.reader;
    if (!reader || !roster.has(reader) || privateViews.has(reader))
      throw Error("Unexpected or duplicate reader");
    privateViews.set(reader,view);
  }
  return [...roster].sort().map(reader=>{
    const view=privateViews.get(reader);
    if (!view) return {reader,inputs:"missing" as const,questions:null};
    const questions=domains.map(domain=>{
      const ledger=witnessLedger({project:cut.project,branch:cut.branch,reader,domain});
      const {entries,paired,scored,hits,brier,allBrier,trust,surfaceWeight}=ledger.advance(view,cut);
      const resolved=entries.filter(call=>call.closed!==undefined).length;
      return {domain,issued:entries.length,pending:entries.length-resolved,resolved,
        paired,scored,hits,brier,allBrier,trust,weightIdentified:surfaceWeight!==null};
    });
    return {reader,inputs:"received" as const,questions};
  });
}

// Identify a specific promise without putting private plans in the output.
// In the current engine the pair can make one such booking on a story day.
export function bookingFamily(booking:Booking) {
  const [a,b]=booking.plans;
  return JSON.stringify(["booking",a.day,...[a.actor,b.actor].sort()]);
}

// A private producer still has to bind this observation to the exact forecast
// and to the reader's actual receipt time. A cancellation by the observer
// never settles the question of whether their partner cancelled.
export function partnerOutcome(original:Booking,evening:Evening,owner:string,subject:string) {
  if (owner===subject || !same(original,evening.slot.booking) ||
      !original.plans.some(p=>p.actor===owner && p.partner===subject))
    throw Error("Wrong booking or parties");
  witnessed(evening); // validates all deliveries and any agreed change of date
  const notice=evening.notices.find(n=>n.from===subject && n.to===owner &&
    n.booked===original.plans[0].day && n.day===evening.day);
  if (!notice || (notice.act!=="arrived" && notice.act!=="cancelled")) return null;
  return {owner,subject,family:bookingFamily(original),domain:"commitment" as const,
    occurredDay:notice.day,verdict:notice.act==="arrived"?"attended" as const:"cancelled" as const};
}
