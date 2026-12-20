import { alertness, answered } from "./silence";
import type { Actor, Run, Step } from "./types";

export type ExchangeHistory = { waiting: number; prompt: number; late: number; pressure: number };
export type PartnerView = ExchangeHistory & { trust: number | null; respect: number | null };
type Outcome = "waiting" | "prompt" | "late" | "pressure" | "example";
export type ViewChange = {
  day: number;
  partner: string;
  request: string;
  kind: Outcome;
  view: PartnerView;
  why: string;
};

// One private ledger per rehearsal. Never add a partner to actor.views.
// Merely adding that edge could stage an encounter and change the world.
export function viewBefore(path: Run, actor: string, partner: string, day: number) {
  for (let i = path.steps.length - 1; i >= 0; i--) {
    const step = path.steps[i];
    if (step.actor !== actor || step.day >= day) continue;
    const change = step.viewChanges?.findLast((c) => c.partner === partner && c.day === step.day);
    if (change) return change;
  }
}

function snapshot(
  person: Actor,
  partner: string,
  changes: Pick<ViewChange, "request" | "partner" | "kind">[],
): PartnerView {
  const outcomes = new Map<string, Outcome>();
  const demands = new Set<string>(),
    examples = new Set<string>();
  for (const c of changes) {
    if (c.partner !== partner) continue;
    if (c.kind === "pressure") demands.add(c.request);
    else if (c.kind === "example") examples.add(c.request);
    else outcomes.set(c.request, c.kind);
  }
  const list = [...outcomes.values()];
  const count = (which: Outcome) => list.filter((k) => k === which).length;
  const waiting = count("waiting");
  const opening = person.views.find((v) => v.partner === partner);
  // Unknown ratings stay unknown. Only repeated independent misses affect
  // trust. Correcting one miss can restore trust without a second reward.
  const trust =
    opening == null ? null : Math.max(0, opening.trust - Math.min(6, 2 * Math.max(0, waiting - 1)));
  const respect =
    opening?.respect == null ? null : Math.min(100, opening.respect + Math.min(6, 2 * examples.size));
  return { trust, respect, waiting, late: count("late"), prompt: count("prompt"), pressure: demands.size };
}

// Close after deliveries. An anxious sender may worry immediately, but
// outbound mail, a subsequent action, and a return each take one story day.
export function recordExchanges(person: Actor, path: Run, today: Step, without?: string) {
  if (today.actor !== person.id) throw Error("Wrong observer");
  const own = path.steps
    .filter((s) => s.actor === person.id && s.day < today.day)
    .sort((a, b) => a.day - b.day);
  const past = [...own.flatMap((s) => s.viewChanges ?? []), ...(today.viewChanges ?? [])];
  function record(partner: string, request: string, kind: Outcome, why: string) {
    if (!partner || partner === today.actor || !request) return;
    const prior = past.filter((c) => c.request === request && c.partner === partner);
    if (prior.some((c) => c.kind === kind)) return;
    if (
      kind !== "pressure" &&
      kind !== "example" &&
      prior.some((c) => c.kind === "prompt" || c.kind === "late")
    )
      return;
    const detail = { day: today.day, partner, request, kind, why };
    const entry: ViewChange = { ...detail, view: snapshot(person, partner, [...past, detail]) };
    past.push(entry);
    (today.viewChanges ??= []).push(entry);
  }
  for (const s of own) {
    const partner = s.dispatch?.recipient ?? (s.answer?.kind === "ask" ? s.answer.sender : undefined);
    const act = s.dispatch ?? s.answer;
    if (!partner || !act || !["share", "challenge", "ask"].includes(act.kind)) continue;
    const age = today.day - s.day;
    if (age < 3 || ![1, 2].every((i) => own.some((r) => r.day === s.day + i))) continue;
    const source = "Day " + s.day;
    const name = act.request;
    const removed = (kind: "silence" | "ask") =>
      without === JSON.stringify(["exchange", today.actor, name, s.day, kind]);
    const example =
      act.kind === "ask" &&
      today.inbox?.some(
        (m) =>
          m.sender === partner &&
          m.inReplyTo === name &&
          m.request !== name &&
          m.sent > s.day &&
          m.sent < today.day,
      );
    if (answered(s, today)) {
      if (s.dispatch && removed("ask")) continue;
      record(
        partner,
        name,
        age === 3 ? "prompt" : "late",
        age === 3
          ? "An answer to the " + source + " request arrived at the first opportunity."
          : "An answer to the " +
              source +
              " request arrived after " +
              age +
              " days. The earlier wait is closed.",
      );
    } else if (age === 3 && !removed("silence")) {
      record(
        partner,
        name,
        "waiting",
        "No answer yet to the " + source + " request. Whether it was read is unknown.",
      );
    }
    if (example)
      record(
        partner,
        name,
        "example",
        "Another comparison arrived in response to the " + source + " request for evidence.",
      );
  }
  // A demand is visible only on delivery. No stress, motive, choice
  // preferences or guess at the sender's private state accompanies it.
  for (const n of today.notices ?? []) {
    if (
      n.demand &&
      n.sent < today.day &&
      own.some(
        (s) =>
          (s.day < n.sent &&
            s.dispatch?.recipient === n.from &&
            s.dispatch.request === n.request &&
            (s.dispatch.kind === "share" || s.dispatch.kind === "challenge")) ||
          s.inbox?.some((m) => m.sender === n.from && m.request === n.request && m.sent < n.sent),
      )
    )
      record(
        n.from,
        n.request,
        "pressure",
        "A demand for an immediate answer arrived. Its motive is unknown.",
      );
  }
}

// Bounded, directional estimate. Negative values make relying on someone
// less appealing. No assumed probability or default trust score.
export function responseWeight(v: ExchangeHistory) {
  return Math.max(-6, Math.min(6, 2 * v.prompt - v.late - 4 * v.waiting));
}

export function exchangeCost(person: Actor, step: Step, change: ViewChange, answer: boolean) {
  const base = answer ? -Math.min(6, 2 * change.view.pressure) : responseWeight(change.view);
  if (!base) return 0;
  const strain = base < 0 ? alertness(person, step.stress, step.happiness) : 0;
  // Compare only outward acts. A private check, wait or deliberate
  // withholding retains the original preference, including a negative one.
  return Math.round((base / 100) * (1 + 1.5 * strain) * 1000) / 1000;
}
