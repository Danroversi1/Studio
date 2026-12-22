// Offline. The scenario supplies dated priority bindings and feasible roles.
// Never inspect an actor's name, the underlying report or another policy.
import { probe, type Action, type Policy, type Values } from "./learning";

export type Aim = "evidence" | "timeliness" | "candor";
export type Priority = { actor: string; source: string; day: number; weight: number; serves: Aim };
export type Participant = Policy & { priorities: readonly Priority[] };
export type Opportunity =
  | { kind: "ask" }
  | { kind: "offer" }
  | { kind: "advise"; promised: boolean; complete: boolean }
  | { kind: "tell" | "relay" };

type Options = Partial<Record<Action, Aim[]>>;
function options(o: Opportunity): Options {
  switch (o.kind) {
    case "ask":
      return { wait: [], confront: ["timeliness"], verify: ["evidence"] };
    case "offer":
      return { wait: ["timeliness"], verify: ["evidence", "candor"] };
    case "advise":
      return o.complete
        ? { wait: [], escalate: ["timeliness", "evidence", "candor"] }
        : { wait: [], verify: o.promised ? ["evidence", "candor"] : ["evidence"], escalate: ["timeliness"] };
    case "tell":
    case "relay":
      return { wait: [], confront: ["candor"], conceal: ["timeliness"] };
  }
}

// A single strongest prior source per action, with stable tie-breaking.
export function datedPriorities(priorities: readonly Priority[], actor: string, day: number) {
  const aims = priorities.filter(p => p.actor === actor && p.day < day);
  const ids = new Set<string>();
  for (const aim of aims) {
    if (!Number.isSafeInteger(aim.day) || aim.day < 1 || !aim.source.trim() ||
      !Number.isFinite(aim.weight) || aim.weight <= 0 || aim.weight > 100 || ids.has(aim.source))
      throw Error("Invalid priority");
    ids.add(aim.source);
  }
  return aims.sort((a, b) => b.weight - a.weight || a.source.localeCompare(b.source));
}

// Director-only trace. A recipient sees only a delivered act. Missing
// preferences cannot silently turn an unavailable choice into an order.
export function decideUndertaking(
  opening: { seed: string; situation: string; id: string },
  person: Participant,
  actor: string,
  recipient: string,
  day: number,
  opportunity: Opportunity,
) {
  if (
    person.actor !== actor || person.situation !== opening.situation || actor === recipient ||
    ![actor, recipient, opening.situation, opening.seed, opening.id].every(v => v.trim()) ||
    !Number.isSafeInteger(day) || day < 1
  ) throw Error("Unmatched decision opening");
  const available = options(opportunity);
  const values: Values = {};
  const sources: Partial<Record<Action, string>> = {};
  const aims = datedPriorities(person.priorities, actor, day);
  for (const action of Object.keys(available) as Action[]) {
    const prior = person.prior[action];
    if (prior === undefined) continue;
    if (!Number.isFinite(prior) || Math.abs(prior) > 1) throw Error("Invalid leaning");
    const best = aims.find(p => available[action]!.includes(p.serves));
    if (best) sources[action] = best.source;
    values[action] = Math.min(1, prior + (best?.weight ?? 0) / 400);
  }
  if (values.wait === undefined || Object.keys(values).length < 2 || !Object.keys(sources).length)
    return undefined;
  const choice = probe({
    id: JSON.stringify(["undertaking-v1", opening.id, opportunity.kind]),
    actor, recipient, situation: opening.situation, day,
  }, opening.seed, values, []);
  return { kind: opportunity.kind, sources, choice };
}
