import { takeRoutes, type RouteSession } from "./route-decisions";
import { allowedMoves } from "../characters/reasoning-pairs";
import type { ProposedMove } from "../characters/reasoning-types";
import type { Goal, Scene, Step, Tactic } from "./types";
import type { FrameKind, PairSide } from "./frames";

// The engine owns every verb. Generated prose is private and cannot become
// dialogue, authorize disclosure, invent a result or create a new concern.
const plans: Record<Exclude<ProposedMove, "decide">, [Tactic, string]> = {
  test: ["probe", "Suggest a test of the result"],
  challenge: ["probe", "Ask what would disprove the claim"],
  ask: ["consult", "Ask for clarification"],
  offer: ["consult", "Offer help"],
  plan: ["plan", "Suggest a time to protect together"],
  pursue: ["plan", "Set aside time for my own plans"],
  pause: ["pause", "Hold back from this conversation"],
};

type Candidate = { role?: "initiator" | "responder"; day: number; side: PairSide; kind: FrameKind; concern: string };

// One goal per actor. Yesterday's reading competes only within the concern
// that won today's normal ranking. Prefer a changed personal reading, then
// the most recent meeting. Only the director can see the two-sided gap.
export function readingGoals() {
  let pending: Candidate[] = [];
  let routes: RouteSession | undefined;
  return {
    remember(scene: Scene, steps: Map<string, Step>) {
      const pair = scene.perspective;
      if (!pair) return;
      routes = takeRoutes(pair);
      routes?.witnessed(pair, steps);
      for (const side of pair.sides) {
        const concern = steps.get(side.actor)?.goal?.concern;
        const role = routes ? side === pair.sides[0] ? "initiator" : "responder" : undefined;
        if (side.proposal && concern) pending.push({ day: scene.day, side, kind: pair.kind, concern, role });
      }
    },
    adopt(steps: Step[], canAct: (step: Step, goal: Goal) => boolean) {
      const choices = pending.reverse().sort((a,b) =>
        Number(b.side.before !== b.side.after) - Number(a.side.before !== a.side.after));
      pending = [];
      if (!choices.length) return;
      for (const step of steps) {
        const { goal } = step;
        if (!goal || !canAct(step, goal) || step.directorBeats?.length || step.cue ||
            step.recalled || step.inbox?.length || step.turn?.kind === "respond") continue;
        const pick = choices.find(c => c.day === step.day - 1 && c.side.actor === step.actor &&
          c.concern === goal.concern);
        const proposed = pick?.side.proposal?.nextMove;
        if (!pick || !proposed || proposed === "decide" ||
            !allowedMoves(pick.kind === "research" ? "peer" : "shared").includes(proposed)) continue;
        const partner = pick.side.partner;
        const move = routes && pick.role ? routes.choose(step, {
          actor: step.actor, partner, role: pick.role, concern: goal.concern, kind: pick.kind,
        }, proposed) : proposed;
        const [tactic, task] = plans[move];
        const why = "Yesterday’s exchange shaped the next step on this concern.";
        const next: Goal = {
          ...goal, partners: [partner], tactic, task: task + ".", why, since: step.day, initiative: false,
          readingMove: { day: step.day - 1, partner, move },
        };
        step.goal = next;
        step.changed = true;
        step.turn = { kind: "adapt", before: goal.aim, why };
      }
    },
  };
}
