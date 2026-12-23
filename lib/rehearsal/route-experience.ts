// Shared by the offline gate and the optional reading policy. Verbs are codes
// from a witnessed performance. A proposed next move never enters this book.
import { allowedMoves } from "../characters/reasoning-pairs";
import type { FrameKind } from "./frames";
import { movementForGoal } from "./goal-judge";
import type { Move, Role } from "./route-policy";

export type Owner = { actor: string; partner: string; concern: string; kind: FrameKind; role: Role };
export type Performance = Owner & { day: number; move: Move; intensity: number; committed: boolean };
export type Outcome = "together" | "broken" | "vague" | "postponed" | "apart" |
  "renewed" | "test-named" | "silence";
export type Receipt = { source: Performance; day: number; outcome: Outcome };
export type Update = Receipt & { delta: number };
export const scopeOf = (a: Owner) => JSON.stringify([a.actor, a.partner, a.concern, a.kind, a.role]);
export const keyOf = (a: Performance) => JSON.stringify([scopeOf(a), a.day]);
export const routesFor = (kind: FrameKind) =>
  allowedMoves(kind === "research" ? "peer" : "shared").filter((m): m is Move => m !== "decide");
const rounded = (x: number) => Math.round(x * 1e9) / 1e9;

export function consequence(source: Performance, reply: Move): Outcome | undefined {
  if (source.move === "pursue") return;
  if (source.kind === "home") {
    if (reply === "plan") return; // Even two specific proposals earn nothing yet.
    if (reply === "offer" && (source.move === "ask" || source.move === "plan")) return "vague";
    if (reply === "pursue") return "apart";
  } else if (reply === "test" && source.role === "initiator") {
    // The peer wanted a falsifiable method. No independent check has passed.
    return "test-named";
  }
  if (reply === "pause") return "postponed";
  if (reply === "ask" || reply === "challenge")
    return source.kind === "home" && source.move === "offer" ? "vague" : "renewed";
}

function rating(outcome: Outcome) {
  const values: Record<Outcome, [number, number]> = {
    together: [1, 1], broken: [-1, 1], vague: [-0.5, 0.8], postponed: [-0.5, 0.5],
    apart: [-1, 0.8], renewed: [-0.5, 0.5], "test-named": [1, 0.8], silence: [-0.5, 0.25],
  };
  const [progress, confidence] = values[outcome];
  return { progress, confidence, reason: outcome };
}

export type Appointment = { due: number; plans: [Performance, Performance] };
export type Attendance = { day: number; actor: string; partner: string; concern: string;
  act: "attended" | "cancelled" };

export function appointment(a: Performance, b: Performance): Appointment {
  if (a.day !== b.day || a.kind !== "home" || b.kind !== "home" || a.actor === b.actor ||
      a.actor !== b.partner || b.actor !== a.partner || a.role === b.role ||
      a.move !== "plan" || b.move !== "plan") throw Error("Expected reciprocal plans");
  return { due: a.day + 1, plans: [a, b] };
}

// The caller must stage a separate, later event. A meeting in the same frame,
// a second offer, a blocked calendar or the end of a run cannot settle a date.
export function settlement(booking: Appointment, events: Attendance[]) {
  const { plans, due } = booking;
  if (appointment(...plans).due !== due) throw Error("Changed appointment");
  const acts = plans.map(p => events.filter(e => e.day === due && e.actor === p.actor &&
    e.partner === p.partner && e.concern === p.concern));
  if (acts.some(a => a.length > 1)) throw Error("Ambiguous attendance");
  if (acts.some(a => a[0]?.act === "cancelled")) return "broken" as const;
  if (acts.every(a => a[0]?.act === "attended")) return "together" as const;
}

export function experience(learn: boolean, omit?: string) {
  const acts: Performance[] = [], receipts: Receipt[] = [], updates: Update[] = [];
  const seen = new Map<string, Performance>(), resolved = new Set<string>();
  function record(a: Performance) {
    if (!routesFor(a.kind).includes(a.move) || a.actor === a.partner || !a.concern ||
        !Number.isSafeInteger(a.day) || a.day < 1 || seen.has(keyOf(a))) throw Error("Invalid witnessed move");
    acts.push(a);
    seen.set(keyOf(a), a);
  }
  function settle(a: Performance, day: number, outcome: Outcome) {
    if (seen.get(keyOf(a)) !== a || day < a.day || resolved.has(keyOf(a))) throw Error("Invalid receipt");
    resolved.add(keyOf(a));
    const fact = { source: a, day, outcome };
    receipts.push(fact);
    if (!learn) return;
    const spent = updates.filter(u => u.source.actor === a.actor && u.source.concern === a.concern &&
      u.day > day - 30).reduce((sum, u) => sum + Math.abs(u.delta), 0);
    const { delta } = movementForGoal(a.intensity, a.committed, rating(outcome), rounded(spent));
    const update = { ...fact, delta: omit === keyOf(a) ? 0 : delta };
    updates.push(update);
    return update;
  }
  function observe(a: Performance, reply: Performance) {
    if (a.actor !== reply.partner || a.partner !== reply.actor || a.kind !== reply.kind || a.role === reply.role ||
        seen.get(keyOf(reply)) !== reply || reply.day < a.day ||
        (a.role === "responder" && reply.day === a.day)) throw Error("Unlinked reply");
    const result = consequence(a, reply.move);
    if (result) return settle(a, reply.day, result);
  }
  function complete(booking: Appointment, events: Attendance[]) {
    const outcome = settlement(booking, events);
    if (!outcome) return [];
    return booking.plans.flatMap(p => settle(p, booking.due, outcome) ?? []);
  }
  function silence(a: Performance, day: number) {
    if (a.day >= day || a.role !== "responder" || ["pause", "pursue"].includes(a.move))
      throw Error("No open reply");
    return settle(a, day, "silence");
  }
  function scores(person: Owner, day: number) {
    const prior = (a: Performance) => scopeOf(a) === scopeOf(person) && a.day < day;
    const history = acts.filter(prior);
    const evidence = receipts.filter(t => prior(t.source) && t.day < day);
    const credits = updates.filter(t => prior(t.source) && t.day < day && t.day > day - 30);
    const ranks = routesFor(person.kind).map(move => {
      // As in learning-v1, one unassigned observation. No pseudo-votes.
      const before = history.filter(a => a.move === move).length / (history.length + 1);
      const delta = credits.filter(t => t.source.move === move).reduce((n, t) => n + t.delta, 0);
      return { move, before, after: rounded(before + delta) };
    });
    return { history, evidence, ranks };
  }
  return { acts, receipts, updates, record, observe, complete, silence, scores };
}
