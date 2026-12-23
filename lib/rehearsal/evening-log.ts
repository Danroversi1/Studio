import { isDeepStrictEqual as same } from "node:util";
import { activity, meetings, reasons } from "./initiative-log";
import { impulseKey, playCommitments, type Arm, type Consideration, type InitiativeWorld } from "./evening-play";
import { keyOf, scopeOf } from "./route-experience";
import { days } from "./horizon-world";
import { witnessed, type Evening } from "./evening-evidence";
import type { Booking } from "./intention-book";

// Count the original promise exactly once, even when its due day moves.
function status(arm: Arm, booking: Booking) {
  const attempts = arm.evenings.filter(e => e.slot.booking === booking);
  const last = attempts.at(-1);
  const moved = attempts.some(e => witnessed(e) === "moved");
  const due = booking.due + Number(moved);
  if (due > days) return { attempts, moved, due, outcome:"pending" };
  if (!last || last.day !== due) throw Error("Missing reserved evening");
  const outcome = witnessed(last);
  return { attempts, moved, due, outcome: outcome === "declined" ? "unknown" : outcome };
}

// The public trace contains only codes, elapsed time and explanations of
// the four registered intentions. It never quotes a person's private text.
const explanations = {
  home: { initiator: "I meant to suggest an evening we could spend together.",
    responder: "I meant to offer to rearrange my commitments so we could make time." },
  research: { initiator: "I meant to challenge an assumption behind the method.",
    responder: "I meant to ask for the detail I needed to check the result myself." },
};

export function report(w: InitiativeWorld, arm: Arm) {
  const thread = (kind: "home" | "research") => w.openings.find(o => o.frame.kind === kind)!.frame;
  const side = (kind: "home" | "research", actor: string) => thread(kind).other === actor ? "visitor" : "hub";
  const intentions = arm.log.filter(l => l.event === "formed").map(l => {
    const end = arm.log.find(other => other.event !== "formed" && scopeOf(other.owner) === scopeOf(l.owner));
    return { pair:l.owner.kind, side:side(l.owner.kind,l.owner.actor), formed:l.origin, through:l.through,
      day:end?.day, event:end?.event ?? "pending", move:l.move, reason:explanations[l.owner.kind][l.owner.role] };
  });
  const replies = arm.replies.map(r => ({ day: r.request.day, side: side("home",r.request.actor),
    move: r.move, reason: r.reason }));
  const describe = (e: Evening) => ({
    day:e.day, outcome:witnessed(e),
    // Choices are director diagnostics. Only addressed notices can reach the other participant.
    decisions:e.choices.map(c => ({ side:side("home",c.actor), choice:c.move, reason:c.reason })),
    notices:e.notices.map(n => ({ ...n, from:side("home",n.from), to:side("home",n.to) })),
  });
  const dates = arm.bookings.map(b => {
    const { attempts,moved,due,outcome } = status(arm,b);
    return { booked:b.plans[0].day, original:b.due, due, moved, outcome,
      agreement:b.closing ? "accepted" : "two plans", attempts:attempts.map(describe) };
  });
  const evidence = arm.receipts.filter(r => r.outcome === "together" || r.outcome === "broken")
    .map(r => ({ day:r.day, booked:r.source.day, observer:side("home",r.source.actor),
      source:r.source.move, outcome:r.outcome }));
  const goals = w.openings.map(({ frame }) => {
    const opportunities = arm.decisions.filter(d => d.owner.kind === frame.kind && d.owner.actor === frame.hub);
    const named = opportunities.filter(d => w.steps.find(s => s.day === d.day && s.actor === frame.hub)
      ?.goal?.partners.includes(frame.other)).length;
    return { pair: frame.kind, hubDays: opportunities.length, named,
      starts: meetings(arm).filter(c => c.act.kind === frame.kind && c.act.actor === frame.hub).length };
  });
  const exchanges = meetings(arm).map(({ act }) => ({ day: act.day, pair: act.kind,
    caller: side(act.kind,act.actor), first: act.move, second: arm.acts.find(a =>
      a.kind === act.kind && a.day === act.day && a.actor === act.partner)!.move }));
  return { intentions, goals, exchanges, replies, dates, evidence, decisions: reasons(w,arm) };
}

export function counts(arm: Arm) {
  const log = arm.log;
  const dates = arm.bookings.map(b => status(arm,b));
  return { ...activity(arm), timeProposals: arm.acts.filter(a => a.kind === "home" && a.move === "plan").length,
    accepted: arm.replies.filter(c => c.move === "accept").length,
    deferred: arm.replies.filter(c => c.move === "pause").length,
    mutual: arm.bookings.filter(b => !b.closing).length,
    moved: dates.filter(d => d.moved).length,
    movedKept: dates.filter(d => d.moved && d.outcome === "together").length,
    movedCancelled: dates.filter(d => d.moved && d.outcome === "broken").length,
    declined: arm.evenings.filter(e => witnessed(e) === "declined").length,
    cancelled: dates.filter(d => d.outcome === "broken").length,
    unknown: dates.filter(d => d.outcome === "unknown").length,
    pending: dates.filter(d => d.outcome === "pending").length,
    formed: log.filter(l => l.event === "formed").length,
    used: log.filter(l => l.event === "used").length,
    expired: log.filter(l => l.event === "expired").length,
    resolved: log.filter(l => l.event === "resolved").length,
    inactive: log.filter(l => l.event === "inactive").length };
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
    if (!restored(off) || !restored(playCommitments(w,true,{ ignoreInhibition: key }))) return [];
    const before = on.updates.filter(u => u.day < day);
    for (const u of before) {
      if (u.delta >= 0 || u.day <= day - 30 || scopeOf(u.source) !== scopeOf(owner)) continue;
      const minus = playCommitments(w,true,{ omit: keyOf(u.source) });
      if (!restored(minus) || !same(minus.updates.filter(v => v.day < day),
          before.map(v => v === u ? { ...v, delta: 0 } : v))) continue;
      seen.add(episode);
      const next = meetings(on).find(c => c.act.day > day && scopeOf(c.act) === scopeOf(owner));
      return [{ day, kind:owner.kind, lessonDay:u.day, outcome:u.outcome, next:next?.act.day ?? null }];
    }
    return [];
  });
}
