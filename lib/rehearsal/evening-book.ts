// Keep the v8 credit ledger, with one change to complete(): authenticate
// the delivered outcome and credit it on the actual (possibly moved) day.
import { movementForGoal } from "./goal-judge";
import { consequence, keyOf, routesFor, scopeOf,
  type Outcome, type Owner, type Performance, type Receipt, type Update } from "./route-experience";
import { replacement, witnessed, type Evening, type Slot } from "./evening-evidence";
import { isDeepStrictEqual as same } from "node:util";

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
  const pending = new Map<string, Slot>();
  const closed = new Set<string>();
  function complete(e: Evening) {
    const outcome = witnessed(e);
    const { booking } = e.slot;
    const [a,b] = booking.plans;
    const id = keyOf(a);
    const prior = pending.get(id);
    if (closed.has(id) || booking.plans.some(p => seen.get(keyOf(p)) !== p || resolved.has(keyOf(p))) ||
        !acts.includes(b) || (prior ? !same(prior,e.slot) : !!e.slot.change))
      throw Error("Unlinked evening");
    if (outcome === "moved") {
      pending.set(id, structuredClone(replacement(e)));
      return [];
    }
    pending.delete(id);
    closed.add(id);
    if (outcome !== "together" && outcome !== "broken") return [];
    return booking.plans.flatMap(p => settle(p, e.day, outcome) ?? []);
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

export function posterior(book: ReturnType<typeof experience>, owner: Owner, day: number) {
  // The existing ledger admits at most one witnessed act per scope and day.
  const { history, evidence } = book.scores(owner, day);
  const verbs = routesFor(owner.kind);
  const updates = book.updates.filter(u => scopeOf(u.source) === scopeOf(owner) &&
    u.day < day && u.day > day - 30);
  const ranks = verbs.map(move => {
    const count = history.filter(a => a.move === move).length;
    const before = (count + 1) / (history.length + verbs.length);
    const delta = updates.filter(u => u.source.move === move).reduce((n, u) => n + u.delta, 0);
    return { move, before, after: Math.round((before + delta) * 1e9) / 1e9 };
  });
  return { history, evidence, ranks };
}
