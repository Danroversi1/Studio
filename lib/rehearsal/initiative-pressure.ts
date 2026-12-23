// Offline dramatic assumptions. Neither the pressure nor the reason alters
// a character's temperament, stress, goal, relationship approval or reward.
import { alertness } from "./silence";
import type { Actor, Pressure, Step } from "./types";
import type { FrameSide } from "./frames";
import type { Move } from "./route-policy";

export type PersonalDeadline = { actor: string; concern: string; knownDay: number; dueDay: number };
export type Contact = { lastContact?: number; unansweredSince?: number; relieved: boolean };
type Input = Contact & { day: number; actor: Actor; concern: Pressure; step: Step; side: FrameSide;
  deadlines?: readonly PersonalDeadline[]; learned: number };
const round = (x: number) => Math.round(x * 1e9) / 1e9;

export function evaluatePressure(input: Input) {
  const { actor, concern, step, day, side, lastContact, unansweredSince, relieved, learned } = input;
  const threshold = actor.threshold;
  const gap = day - (lastContact ?? 1);
  const intensity = Math.max(0, concern.intensity - (day - 1) * concern.fade);
  if (!Number.isSafeInteger(day) || day < 1 || gap < 0 || step.actor !== actor.id || step.day !== day ||
      !Number.isFinite(intensity) || intensity > 100 || !Number.isFinite(threshold) || threshold <= 0 ||
      threshold > 100 || !Number.isFinite(learned) || Math.abs(learned) > 0.40000001 ||
      (unansweredSince !== undefined && (unansweredSince > day || unansweredSince < 1)))
    throw Error("Invalid initiative input");
  // A commitment flag, market date or phrase in a concern is never a due date.
  let deadline = 0;
  for (const d of input.deadlines ?? []) {
    if (d.actor !== actor.id || d.concern !== concern.id) continue;
    if (!Number.isSafeInteger(d.knownDay) || !Number.isSafeInteger(d.dueDay) ||
        d.knownDay < 1 || d.knownDay > d.dueDay) throw Error("Invalid personal deadline");
    if (d.knownDay <= day && day <= d.dueDay) deadline = Math.max(deadline, 25 / (1 + d.dueDay - day));
  }
  const strain = alertness(actor, step.stress, step.happiness);
  const stress = 10 * strain;
  const dread = (side.outlook === "strained" ? 10 : side.outlook === "guarded" ? 5 : 0) +
    20 * Math.max(0, 2 * strain - 1);
  const age = 100 * (1 - (1 - intensity / 1000) ** gap);
  const unresolved = relieved ? 0 : intensity / 4;
  const owed = unansweredSince === undefined ? 0 : intensity / 4;
  const inhibition = Math.max(0, -100 * learned);
  const gross = round(age + unresolved + owed + deadline + stress);
  const net = round(gross - dread - inhibition);
  return { gap, intensity, age, unresolved, owed, deadline, stress, dread, inhibition, gross, net,
    threshold, avoided: gross >= threshold && net < threshold };
}
export type Reading = ReturnType<typeof evaluatePressure>;

// The answer to my ask can ease the urge to call even when the outcome
// (a completed test or a kept date) is still unknown. A question I asked
// second has no answer yet. A partner's private hesitation is never observed.
export function afterContact(before: Contact, day: number, own: Move, other: Move,
    first: boolean): Contact {
  const asked = own === "ask" || own === "challenge";
  const answered = first && (other === "test" || other === "plan");
  const relieved = answered || (!first && !asked && (other === "test" || other === "plan"));
  return { lastContact: day, relieved,
    unansweredSince: relieved ? undefined : before.unansweredSince ?? (asked ? day : undefined) };
}
