// The public view contains only role labels and observed deliveries. The
// decision log remains separate from what a partner can know.
import { isDeepStrictEqual as same } from "node:util";
import { counts as originalCounts, report as originalReport } from "./evening-log";
import { meetings } from "./initiative-log";
import { impulseKey, playCancellations, reviewKey, type Arm, type Consideration,
  type InitiativeWorld } from "./cancellation-play";
import { keyOf, scopeOf } from "./route-experience";
import { witnessed } from "./evening-evidence";

export function counts(arm: Arm) {
  const sent = arm.reactions;
  const costs = arm.updates.filter(u => u.target === "cancellation");
  return { ...originalCounts(arm), unilateral:sent.length,
    responses:sent.filter(r => r.response).length,
    renewed:sent.filter(r => r.response?.outcome === "renewed").length,
    apart:sent.filter(r => r.response?.outcome === "apart").length,
    postponed:sent.filter(r => r.response?.outcome === "postponed").length,
    pendingResponse:sent.filter(r => !r.response).length,
    costs:costs.filter(u => u.delta).length, capped:costs.filter(u => !u.delta).length,
    reconsidered:arm.reviews.length, protectionDecisions:arm.reviews.filter(r => r.before.move !== r.after.move).length };
}

export function report(w: InitiativeWorld, arm: Arm) {
  const home = w.openings.find(o => o.frame.kind === "home")?.frame;
  const role = (actor:string) => home?.hub === actor ? "hub" : "visitor";
  const responses = arm.reactions.map(({ source, cancelled, response }) => {
    const lesson = arm.updates.find(u => u.target === "cancellation" && u.source === source);
    return { booked:source.day, cancelled, observer:role(source.actor), from:role(source.partner),
      received:response?.reply.day, gap:response && response.reply.day - cancelled,
      move:response?.reply.move, evidence:response?.outcome ?? (response ? "unknown" : "none"),
      credit:lesson ? lesson.delta ? "applied" : "capped" : "none" };
  });
  const reviews = arm.reviews.map(r => ({ booked:r.plan.day, day:r.day, side:role(r.plan.actor),
    receipts:r.credits.map(u => u.day), before:r.before.move, after:r.after.move }));
  return { ...originalReport(w,arm), responses, reviews };
}

function prior(arm: Arm, d: Consideration) {
  return [arm.choices.filter(c => c.act.day < d.day).map(c => [c.act, c.visible, c.basis, c.lapse, c.trial]),
    arm.receipts.filter(r => r.day < d.day), arm.visits.filter(v => v.day < d.day),
    arm.replies.filter(r => r.request.day < d.day), arm.log.filter(l => l.day < d.day),
    arm.evenings.filter(e => e.day < d.day).map(e => e.notices)];
}

// Diagnostic only. A missed meeting never contributes a point to the gate.
// Count the first proven delay per caller and interval, not each waiting day.
export function provenDelays(w: InitiativeWorld, off: Arm, on: Arm) {
  const seen = new Set<string>();
  return on.decisions.flatMap(d => {
    const { day, owner, reading: r } = d;
    const episode = JSON.stringify([scopeOf(owner), d.contact.lastContact]);
    if (d.decision !== "avoided" || !r.inhibition || r.net + r.inhibition < r.threshold ||
        seen.has(episode) || meetings(on).some(c => c.act.kind === owner.kind && c.act.day === day)) return [];
    const key = impulseKey(owner,day);
    const restored = (arm: Arm) => {
      const other = arm.decisions.find(x => impulseKey(x.owner,x.day) === key);
      return other?.decision === "reached" && same(d.contact,other.contact) &&
        same(prior(arm,d),prior(on,d));
    };
    if (!restored(off) || !restored(playCancellations(w,true,{ ignoreInhibition: key }))) return [];
    const before = on.updates.filter(u => u.day < day);
    for (const u of before) {
      if (u.target !== "route" || u.delta >= 0 || u.day <= day - 30 || scopeOf(u.source) !== scopeOf(owner)) continue;
      const minus = playCancellations(w,true,{ omit: keyOf(u.source) });
      if (!restored(minus) || !same(minus.updates.filter(v => v.day < day),
          before.map(v => v === u ? { ...v, delta: 0 } : v))) continue;
      seen.add(episode);
      const next = meetings(on).find(c => c.act.day > day && scopeOf(c.act) === scopeOf(owner));
      return [{ day, kind:owner.kind, lessonDay:u.day, outcome:u.outcome, next:next?.act.day ?? null }];
    }
    return [];
  });
}

// This asks a narrower question than the strict gate. Given the evening
// actually booked, did one witnessed response change the next decision?
// The control may never have booked that date. Use two local replays and
// require all earlier actions and credits (except the one debit) to match.
export function provenProtection(w: InitiativeWorld, on: Arm) {
  return on.reviews.flatMap(r => {
    if (r.before.move === r.after.move) return [];
    const { plan, day } = r;
    const at = (arm:Arm) => arm.evenings.find(e => e.day === day &&
      e.slot.booking.plans.some(p => keyOf(p) === keyOf(plan)));
    const prefix = (arm:Arm) => [arm.choices.filter(c => c.act.day < day),
      arm.evenings.filter(e => e.day < day), arm.receipts.filter(t => t.day < day),
      arm.decisions.filter(d => d.day < day), arm.log.filter(l => l.day < day)];
    const current = at(on)!;
    const before = on.updates.filter(u => u.day < day);
    const restores = (arm:Arm) => {
      const event = at(arm);
      return event && same(event.slot,current.slot) && same(event.choices,current.choices.map(c =>
        c.actor === plan.actor ? r.before : c)) && same(prefix(arm),prefix(on));
    };
    const local = playCancellations(w,true,{ ignoreCost:reviewKey(plan,day) });
    if (!restores(local)) return [];
    for (const u of r.credits) {
      const minus = playCancellations(w,true,{ omit:keyOf(u.source) });
      if (!restores(minus) || !same(minus.updates.filter(v => v.day < day),
          before.map(v => v === u ? { ...v, delta:0 } : v))) continue;
      const fact = on.reactions.find(x => x.source === u.source);
      if (!fact?.response || fact.response.reply.day !== u.day || fact.response.outcome !== u.outcome)
        throw Error("Missing delivered response");
      return [{ day, booked:plan.day, cancelled:fact.cancelled, receipt:u.day, outcome:u.outcome,
        role:plan.role, from:r.before.move, to:r.after.move,
        delivered:witnessed(current), without:witnessed(at(local)!) }];
    }
    return [];
  });
}
