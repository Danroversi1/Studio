// A delivered cancellation supplies context, never an extra meeting.
import { chooseEvening, type Choice } from "./evening-choice";
import { movementForGoal } from "./goal-judge";
import type { FrameSide } from "./frames";
import type { Move } from "./route-policy";

export function returnOrder(order: Move[], side: FrameSide, strained: boolean, otherDue: boolean) {
  // Use all five legal home moves and the original prior. This order can
  // break ties only. A private pause uses up this opportunity to reach out.
  const first: Move[] = otherDue || (side.behavior === "pursue" && side.knowledge === "knows")
    ? ["pursue","ask"] : strained ? ["pause","ask"] : side.outlook === "strained"
    ? ["pursue","pause"] : ["ask","plan"];
  return [...new Set([...first, ...order])];
}

type Input = Parameters<typeof chooseEvening>[0];
const weight = (n: number, committed: boolean) =>
  movementForGoal(n,committed,{ progress:0, confidence:0, reason:"comparison" },0).weight;

export function reconsider(input: Input, cost: number): Choice {
  if (!Number.isFinite(cost) || cost < 0 || cost > 0.40000001) throw Error("Invalid accrued cost");
  const base = chooseEvening(input);
  if (!cost || base.reason !== "another priority") return base;
  // Price the risk of foregoing time only for this booking. Preserve
  // unavailable days, competing obligations, strain and separate plans.
  const rival = input.step.goal!;
  if (weight(rival.intensity,!!rival.commitment) - weight(input.level,true) > cost + 1e-9) return base;
  return { actor:base.actor, day:base.day, move:"protect", reason:"time takes priority",
    acceptsTomorrow:!input.knownConflictTomorrow };
}
