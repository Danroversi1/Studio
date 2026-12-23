// Offline only. Keep v9 as the authority for whether an appointment happened.
// The cancelling side cannot learn the cost of a notice merely by sending it.
import { experience, posterior } from "./evening-book";
import { witnessed, type Evening } from "./evening-evidence";
import { movementForGoal } from "./goal-judge";
import { keyOf, scopeOf, type Owner, type Outcome, type Performance, type Receipt,
  type Update } from "./route-experience";

const rounded = (x: number) => Math.round(x * 1e9) / 1e9;

function rating(outcome: Outcome) {
  const values: Record<Outcome, [number, number]> = {
    together: [1, 1], broken: [-1, 1], vague: [-0.5, 0.8], postponed: [-0.5, 0.5],
    apart: [-1, 0.8], renewed: [-0.5, 0.5], "test-named": [1, 0.8], silence: [-0.5, 0.25],
  };
  const [progress, confidence] = values[outcome];
  return { progress, confidence, reason: outcome };
}

type Notice = { source: Performance; recipient: Performance; cancelled: number };
type Response = { reply: Performance; outcome?: "renewed" | "postponed" | "apart" };
export type Reaction = Notice & { response?: Response };
export type Lesson = Update & { target: "route" | "cancellation" };

export function cancellationBook(learn: boolean, omit?: string) {
  const facts = experience(false);
  const updates: Lesson[] = [], reactions: Reaction[] = [];
  const sent = new Set<string>();
  function rate(fact: Receipt, target: Lesson["target"]) {
    if (!learn) return;
    const { source: a, day, outcome } = fact;
    const spent = updates.filter(u => u.source.actor === a.actor && u.source.concern === a.concern &&
      u.day > day - 30).reduce((sum, u) => sum + Math.abs(u.delta), 0);
    const { delta } = movementForGoal(a.intensity, a.committed, rating(outcome), rounded(spent));
    updates.push({ ...fact, target, delta: omit === keyOf(a) ? 0 : delta });
  }
  function observe(a: Performance, reply: Performance) {
    const start = facts.receipts.length;
    facts.observe(a,reply);
    for (const fact of facts.receipts.slice(start)) rate(fact,"route");
  }
  function complete(e: Evening) {
    const start = facts.receipts.length;
    facts.complete(e);
    if (witnessed(e) === "broken") {
      const plans = e.slot.booking.plans;
      for (const n of e.notices) {
        const source = plans.find(p => p.actor === n.from)!;
        const recipient = plans.find(p => p.actor === n.to)!;
        sent.add(keyOf(source));
        // Two independent cancellations cannot be reactions to each other.
        if (e.notices.length === 1) reactions.push({ source, recipient, cancelled:e.day });
      }
    }
    for (const fact of facts.receipts.slice(start))
      if (!sent.has(keyOf(fact.source))) rate(fact,"route");
  }

  // Both kinds of turn can carry a response. An unsent hesitation has
  // no public performance and never consumes this link.
  function pending(owner: Owner, day: number) {
    return reactions.find(r => !r.response && r.cancelled < day &&
      r.recipient.actor === owner.actor && r.recipient.partner === owner.partner &&
      r.recipient.concern === owner.concern && owner.kind === "home");
  }
  function record(a: Performance) {
    if (a.role === "initiator" && a.move === "pause") throw Error("Private hesitation");
    facts.record(a);
    const r = pending(a,a.day);
    if (!r) return;
    // A return request explicitly seeks confirmation after the broken date.
    // Merely offering help says nothing about the lost evening.
    const outcome = a.move === "pursue" ? "apart" : a.move === "pause" ? "postponed" :
      a.move === "ask" || a.move === "plan" ? "renewed" : undefined;
    r.response = { reply:a, outcome };
    if (outcome) rate({ source:r.source, day:a.day, outcome },"cancellation");
  }
  function routes() {
    return updates.filter(u => u.target === "route");
  }
  function ranks(owner: Owner, day: number) {
    const choice = posterior({ ...facts, updates:routes() },owner,day);
    // Only route-eligible evidence supports reachability in the scan.
    choice.evidence = choice.evidence.filter(r => !sent.has(keyOf(r.source)));
    return choice;
  }
  function costs(plan: Performance, day: number) {
    return updates.filter(u => u.target === "cancellation" && u.delta < 0 &&
      scopeOf(u.source) === scopeOf(plan) && u.day < day && u.day > day - 30);
  }
  return { acts:facts.acts, receipts:facts.receipts, reactions, updates, routes, ranks,
    pending, costs, record, observe, complete };
}
