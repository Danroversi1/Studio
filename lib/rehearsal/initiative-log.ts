import { isDeepStrictEqual as same } from "node:util";
import { impulseKey, playInitiative, type Arm, type Consideration, type InitiativeWorld } from "./initiative-play";
import { keyOf, scopeOf } from "./route-experience";
import type { FrameKind } from "./frames";

// Count a conversation once, even if both sides wanted to start it.
// A visible one-sided departure, an unplayed plan and a booking are distinct.
export function meetings(arm: Arm) {
  return arm.choices.filter(c => c.visible && c.act.role === "initiator" &&
    arm.acts.some(a => a.day === c.act.day && a.kind === c.act.kind && a.actor === c.act.partner &&
      a.partner === c.act.actor && a.role === "responder"));
}

export function activity(arm: Arm) {
  const pairs = meetings(arm);
  const count = (kind: FrameKind, second: boolean) =>
    pairs.filter(c => c.act.kind === kind && (c.act.day > 30) === second).length;
  return {
    research1: count("research",false), research2: count("research",true),
    home1: count("home",false), home2: count("home",true),
    openings: pairs.filter(c => c.basis.origin === "opening").length,
    initiated: pairs.filter(c => c.basis.origin === "initiative").length,
    avoidedDays: arm.decisions.filter(d => d.decision === "avoided").length,
    held: arm.decisions.filter(d => d.decision === "pause").length,
    blockedCrossings: arm.decisions.filter(d => d.decision === "blocked" && d.crossed === d.day).length,
    datesKept: new Set(arm.receipts.filter(r => r.outcome === "together").map(r => r.day)).size,
  };
}

// Only aggregate roles, time and reasons leave the offline book. No IDs,
// personal thresholds, story text or private names are part of a public log.
export function reasons(w: InitiativeWorld, arm: Arm) {
  return arm.decisions.flatMap(d => {
    if (!["reached","avoided","pause","separate"].includes(d.decision)) return [];
    const { owner, day, decision, reading: r } = d;
    const frame = w.openings.find(o => o.frame.kind === owner.kind)!.frame;
    const reason = [
      d.contact.lastContact ? `${r.gap} days since contact` : "no earlier exchange",
      r.owed ? `question open since day ${d.contact.unansweredSince}` : "",
      d.contact.relieved ? "previous concrete answer" : "unresolved concern",
      r.deadline ? "personal deadline approaching" : "",
      r.stress ? "above resting alertness" : "",
      r.dread ? "reluctance" : "", r.inhibition ? "past setbacks" : "",
      d.crossed && d.crossed < day ? `pending since day ${d.crossed}` : "",
    ].filter(Boolean).join(", ");
    return [{ day, pair: owner.kind, caller: owner.actor === frame.other ? "visitor" : "hub", decision, reason }];
  });
}

function prior(arm: Arm, d: Consideration) {
  return [arm.choices.filter(c => c.act.day < d.day).map(c => [c.act, c.visible, c.basis, c.lapse, c.trial]),
    arm.receipts.filter(r => r.day < d.day), arm.visits.filter(v => v.day < d.day)];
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
    if (!restored(off) || !restored(playInitiative(w,true,{ ignoreInhibition: key }))) return [];
    const before = on.updates.filter(u => u.day < day);
    for (const u of before) {
      if (u.delta >= 0 || u.day <= day - 30 || scopeOf(u.source) !== scopeOf(owner)) continue;
      const minus = playInitiative(w,true,{ omit: keyOf(u.source) });
      if (!restored(minus) || !same(minus.updates.filter(v => v.day < day),
          before.map(v => v === u ? { ...v, delta: 0 } : v))) continue;
      seen.add(episode);
      return [{ day, kind: owner.kind, lessonDay: u.day, outcome: u.outcome }];
    }
    return [];
  });
}
