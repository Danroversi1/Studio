import type { Observed } from "./aftermath";
import type { Pressure, Run, Seed } from "./types";

export type SelfModel = {
  restStress: number;
  restHappiness: number;
  recoveryPercent: number;
  breakingPoint: number;
  currentStress: number;
  correspondent: { name: string; trust: number | null; respect: number | null } | null;
  activeConcern: { title: string; kind: Pressure["kind"]; intensity: number } | null;
};

// Only the observer's own state on the date of the observation. A later
// change of focus cannot replace the concern that prompted this exchange.
export function selfModel(seed: Seed, path: Run, event: Observed): SelfModel {
  const { receipt, action } = event;
  const { actor, day } = receipt;
  const { step, fact } = action;
  const person = seed.actors.find((a) => a.id === actor);
  const concern = person?.concerns.find((c) => c.id === fact.concern);
  const today = path.steps.filter((s) => s.actor === actor && s.day === day);
  if (
    !person ||
    !concern ||
    today.length !== 1 ||
    !Number.isFinite(today[0].stress) ||
    step.actor !== actor ||
    fact.actor !== actor ||
    step.day !== receipt.actionDay ||
    step.day < seed.day ||
    step.day >= day ||
    action.request !== receipt.request ||
    (step.dispatch ?? step.answer)?.request !== receipt.request
  )
    throw Error("Missing observer context");

  // A list of possible contacts says nothing about whom the person wrote
  // to. A reader can already identify the sender even if they never reply.
  const { dispatch, answer } = step;
  const partner =
    dispatch?.kind === "share" || dispatch?.kind === "challenge" ? dispatch.recipient : answer?.sender;
  let correspondent: SelfModel["correspondent"] = null;
  if (partner) {
    const other = seed.actors.find((a) => a.id === partner);
    if (!other || partner === actor) throw Error("Missing correspondent");
    const view = person.views.find((v) => v.partner === partner);
    correspondent = { name: other.name, trust: view?.trust ?? null, respect: view?.respect ?? null };
  }
  // Same starting day and linear fade as the rehearsal engine, before
  // attention modifies priority. Never include a different active concern.
  const intensity = concern.intensity - (day - seed.day) * concern.fade;
  return {
    restStress: person.restStress,
    restHappiness: person.restHappiness,
    recoveryPercent: person.rate,
    breakingPoint: person.threshold,
    currentStress: today[0].stress,
    correspondent,
    activeConcern: intensity > 0 ? { title: concern.title, kind: concern.kind, intensity } : null,
  };
}
