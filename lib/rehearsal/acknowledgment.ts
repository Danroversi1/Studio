import type { CommunicationStudy, CommunicationTrace } from "./communication";
import type { Run, Step, Tactic } from "./types";

export type UpdateDecision = {
  send: boolean;
  basis: { day: number; tactic: Tactic }[];
  communication?: CommunicationTrace;
};
export type UpdateExperiment = "voluntary" | "lost" | CommunicationStudy;

// The decision to investigate is already made. Consult only the reader's
// own approach to this concern. One vote per encounter day, however many
// people were there. No additional draw can advance the action stream.
export function chooseUpdate(path: Run, step: Step, concern: string): UpdateDecision {
  const { actor, day } = step;
  const dates = new Set(
    path.scenes
      .filter((s) => s.day >= day - 7 && s.day < day && (s.left === actor || s.right === actor))
      .map((s) => s.day),
  );
  const basis: UpdateDecision["basis"] = [];
  if (step.goal?.concern === concern) basis.push({ day, tactic: step.goal.tactic });
  let past = 0;
  for (const d of [...dates].sort((a, b) => b - a)) {
    const goal = path.steps.find((s) => s.actor === actor && s.day === d)?.goal;
    if (goal?.concern !== concern) continue;
    basis.push({ day: d, tactic: goal.tactic });
    if (++past === 2) break;
  }
  const votes = basis.map((b) => ["consult", "press", "probe", "plan"].includes(b.tactic));
  const balance = votes.reduce((n, yes) => n + (yes ? 1 : -1), 0);
  return { send: balance === 0 ? (votes[0] ?? false) : balance > 0, basis };
}
