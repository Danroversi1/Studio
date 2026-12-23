// Offline v9. Choose from this actor's own due-day state. The agreement
// identifies the partner even if the current top goal names nobody.
import { movementForGoal } from "./goal-judge";
import type { Performance } from "./route-experience";
import type { Actor, Step } from "./types";
import type { FrameSide } from "./frames";

type Conflict = "another priority" | "a conflicting obligation" | "I need more time";
type Withdrawal = "a separate plan" | "my plans have changed";
type Action =
  | { move: "protect"; reason: "time takes priority" }
  | { move: "renegotiate"; reason: Conflict }
  | { move: "cancel"; reason: Withdrawal | Conflict }
  | { move: "unavailable"; reason: "no delivery" };
export type Choice = Action & { actor: string; day: number; acceptsTomorrow: boolean };

type Context = {
  plan: Performance; actor: Actor; step: Step; side: FrameSide; level: number;
  held: boolean; busy: boolean; replacement: boolean; knownConflictTomorrow: boolean;
};

// Transfer the existing commitment weighting to this comparison only.
// No credit, new coefficient, private text or look-ahead enters the rank.
function weight(level: number, committed: boolean) {
  return movementForGoal(level,committed,{ progress:0, confidence:0, reason:"comparison" },0).weight;
}

export function chooseEvening(input: Context): Choice {
  const { plan, actor, step, side, level, held, busy, replacement } = input;
  if (plan.kind !== "home" || plan.actor !== actor.id || step.actor !== actor.id ||
      step.day <= plan.day || !Number.isFinite(level)) throw Error("Invalid evening context");
  const { goal } = step;
  const identity = { actor: actor.id, day: step.day };
  if (!goal || held || step.mistake || step.stress >= actor.threshold)
    return { ...identity, move:"unavailable", reason:"no delivery", acceptsTomorrow:false };
  const ownPlan = goal.concern === plan.concern && goal.readingMove?.partner === plan.partner
    ? goal.readingMove.move : undefined;
  if (level <= 0 || ownPlan === "pursue" || (side.behavior === "pursue" && side.knowledge === "knows"))
    return { ...identity, move:"cancel", reason:level <= 0 ? "my plans have changed" : "a separate plan",
      acceptsTomorrow:false };
  const stronger = goal.concern !== plan.concern && weight(goal.intensity,!!goal.commitment) > weight(level,true);
  const conflict: Conflict | undefined = busy ? "a conflicting obligation" :
    step.stress >= actor.threshold - 10 || side.outlook === "strained" ? "I need more time" :
    stronger ? "another priority" : undefined;
  const acceptsTomorrow = !input.knownConflictTomorrow;
  if (!conflict) return { ...identity, move:"protect", reason:"time takes priority", acceptsTomorrow };
  // One mutually agreed change. A second conflict requires a fresh decision
  // and an explicit notice. A previous move by itself never cancels a date.
  if (replacement || !acceptsTomorrow)
    return { ...identity, move:"cancel", reason:conflict, acceptsTomorrow:false };
  return { ...identity, move:"renegotiate", reason:conflict, acceptsTomorrow };
}
