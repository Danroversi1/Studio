// Frozen offline inputs only. The experiment has no provider or storage adapter.
import records from "../../benchmarks/learning-emergence-v5.proposals.json";
import { readProposal } from "../characters/reasoning";
import { lapseChance, stressMistake } from "./lapse";
import { keyOf, routesFor, scopeOf, type Owner } from "./route-experience";
import type { World } from "./route-play";
import type { Move } from "./route-policy";
import type { Step } from "./types";

export const stream = "learning-emergence-v5";

export function validateRecords(rows: typeof records) {
  const codes = new Map<string, Move>();
  for (const { kind, role, offset, reading } of rows) {
    const key = JSON.stringify([kind, role, offset]);
    if ((kind !== "home" && kind !== "research") || (role !== "initiator" && role !== "responder") ||
        offset !== 1 || codes.has(key)) throw Error("Invalid reading slot");
    const checked = readProposal({ system: "", user: "", ruleCount: 1,
      evidence: ["witnessed","aim"], allowed: routesFor(kind) }, reading);
    if (!checked || checked.nextMove === "decide") throw Error("Invalid reading proposal");
    codes.set(key, checked.nextMove);
  }
  if (codes.size !== 4) throw Error("Incomplete recording");
  // Each kind has exactly one pair in this opening. No mutable cursor that
  // could shift a missed proposal to another day, person or conversation.
  return (owner: Owner, offset: number) => codes.get(JSON.stringify([owner.kind, owner.role, offset]));
}

export const recorded = validateRecords(records);

type Pressure = { chance: number; runner?: Move; lapse?: Move };
export function pressure(w: World, step: Step, owner: Owner, order: Move[],
    scores: Record<string, number>, exploring: boolean): Pressure {
  const a = w.seed.actors.find(x => x.id === owner.actor);
  if (!a || a.id !== step.actor || w.seed.emotionalFeedback !== true || step.mistake || exploring ||
      step.stress >= a.threshold) return { chance: 0 };
  const chance = lapseChance(step.stress, a.restStress, a.threshold);
  if (!chance) return { chance: 0 };
  const legal = routesFor(owner.kind);
  const [first, runner] = order.filter(m => legal.includes(m) && Number.isFinite(scores[m]))
    .sort((a,b) => scores[b] - scores[a]);
  if (!first || !runner || scores[first] <= scores[runner] || scores[runner] < 0) return { chance: 0 };

  // The dispatch helper is typed for a different vocabulary. Only the top
  // two numeric slots matter. Their labels are absent from the random key
  // and cannot become an action, evidence or a lesson in this ledger.
  const values = { wait: scores[first], verify: scores[runner] };
  const id = keyOf({ ...owner, day: step.day, intensity: 0, committed: false, move: first });
  const slip = stressMistake({ actor: a.id, day: step.day, situation: scopeOf(owner), id,
    before: values, after: values, on: "wait", off: "wait", draw: 0, tieOrder: ["wait","verify"],
    explore: false, lessons: [] }, stream, step.stress, a.restStress, a.threshold);
  return { chance, runner, ...(slip && { lapse: runner }) };
}
