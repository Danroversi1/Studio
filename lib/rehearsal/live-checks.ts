import type { RetestCase, RetestRequest } from "./retests";
import type { Cue, Step } from "./types";
import type { DailySeed as Seed } from "./daily-seed";

// One private, chronological ledger per replay. A completed comparison frees
// an agenda slot. It does not erase the underlying fear, evidence or memory.
export function liveChecks(seed: Seed) {
  if (seed.routeLearning !== true || seed.routeVersion !== 2) return;
  const key = (actor: string, concern: string) => JSON.stringify([actor, concern]);
  const checks = new Map<string, { request: string; done: boolean }>();

  // Called only for witnessedRequests, never for an intention or a proposal.
  // A comparison cannot settle a safety standard or a release decision.
  function file(request: RetestRequest, source: Step) {
    const cue = source.cue;
    if (source.actor !== request.actor || source.day !== request.day ||
        cue?.type !== "Report" || cue.angle !== "evaluation" || cue.id !== request.subject ||
        source.goal?.tactic !== "verify" || source.goal.concern !== cue.concern) return;
    checks.set(key(source.actor, cue.concern), { request: request.id, done: false });
  }

  function receive(step: Step, concern: string, request: RetestRequest, status: RetestCase["status"]) {
    const check = checks.get(key(step.actor, concern));
    if (!check || check.request !== request.id || request.actor !== step.actor || request.day >= step.day ||
        !step.labReplies?.some(reply => reply.request === request.id) ||
        (status !== "consistent" && status !== "different")) return;
    check.done = true;
  }

  function agenda(actor: string, cue?: Cue, linked?: string, mail?: { concern: string }[]) {
    // New work can arrive even on the old reply's delivery day. A later
    // answer about an earlier version must not park the new task.
    if (cue) checks.delete(key(actor, cue.concern));
    if (linked) checks.delete(key(actor, linked));
    for (const letter of mail ?? []) checks.delete(key(actor, letter.concern));
    return (concern: string) => checks.get(key(actor, concern))?.done === true;
  }

  // A result can still be considered privately on an otherwise free day.
  // Never reinstate a finished check as the actor's primary objective.
  function canReview(step: Step, concern: string, request: RetestRequest) {
    const check = checks.get(key(step.actor, concern));
    if (!check?.done || check.request !== request.id || step.actor !== request.actor ||
        step.goal || step.directorBeats?.length) return false;
    const person = seed.actors.find(a => a.id === step.actor);
    const c = person?.concerns.find(c => c.id === concern);
    return !!person && !!c && step.stress < person.threshold &&
      c.intensity - (step.day - seed.day) * c.fade > 0 &&
      !seed.intentPolicy?.moves.some(m => m.actor === step.actor && m.concern === concern && m.tactic === "pause");
  }
  return { file, receive, agenda, canReview };
}
