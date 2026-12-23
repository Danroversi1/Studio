// Offline v8 only. Preserve both witnessed moves, including the question that
// prompted a time. Accepting is a closing reply, never a second scored move.
import { movementForGoal } from "./goal-judge";
import { appointment, consequence, keyOf, routesFor, scopeOf, type Attendance,
  type Outcome, type Owner, type Performance, type Receipt, type Update } from "./route-experience";

export const sharedReplies = ["accept", "pause"] as const;
type Reason = "ready to agree" | "unavailable" | "under strain" | "separate plans";
export type Closing = { request: Performance; proposal: Performance;
  move: typeof sharedReplies[number]; reason: Reason };
export type Booking = { due: number; plans: [Performance, Performance]; closing?: Closing };

function validPair(a: Performance, b: Performance) {
  return a.kind === "home" && b.kind === "home" && a.day === b.day &&
    a.actor !== b.actor && a.actor === b.partner && b.actor === a.partner &&
    a.role === "initiator" && b.role === "responder" && b.move === "plan" &&
    (a.move === "ask" || a.move === "offer");
}

// The original requester gets the last word on a concrete time proposed
// second. Use only what that person knows now. Never inspect tomorrow's agenda.
export function answerTime(request: Performance, proposal: Performance,
    own: { available: boolean; strained: boolean; separate: boolean }): Closing | undefined {
  if (!validPair(request, proposal)) return;
  const reason = !own.available ? "unavailable" : own.separate ? "separate plans" :
    own.strained ? "under strain" : "ready to agree";
  return { request, proposal, reason, move: reason === "ready to agree" ? "accept" : "pause" };
}

export function reserve(a: Performance, b: Performance, closing?: Closing): Booking {
  if (!closing) return appointment(a, b);
  if (!validPair(a,b) || closing.request !== a || closing.proposal !== b ||
      closing.move !== "accept" || closing.reason !== "ready to agree")
    throw Error("No matching acceptance");
  return { due: a.day + 1, plans: [a,b], closing };
}

export function settlement(booking: Booking, events: Attendance[]) {
  const { plans, due } = booking;
  if (reserve(...plans, booking.closing).due !== due) throw Error("Changed appointment");
  const acts = plans.map(p => events.filter(e => e.day === due && e.actor === p.actor &&
    e.partner === p.partner && e.concern === p.concern));
  if (acts.some(a => a.length > 1)) throw Error("Ambiguous attendance");
  if (acts.some(a => a[0]?.act === "cancelled")) return "broken" as const;
  if (acts.every(a => a[0]?.act === "attended")) return "together" as const;
}

// The frozen book requires two plan verbs. Its scoring and attribution
// functions below are checked against the original source at registration.
const rounded = (x: number) => Math.round(x * 1e9) / 1e9;

function rating(outcome: Outcome) {
  const values: Record<Outcome, [number, number]> = {
    together: [1, 1], broken: [-1, 1], vague: [-0.5, 0.8], postponed: [-0.5, 0.5],
    apart: [-1, 0.8], renewed: [-0.5, 0.5], "test-named": [1, 0.8], silence: [-0.5, 0.25],
  };
  const [progress, confidence] = values[outcome];
  return { progress, confidence, reason: outcome };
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
  function complete(booking: Booking, events: Attendance[]) {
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
