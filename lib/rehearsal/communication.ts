import { demandEffect, type DemandStudy } from "./demand";
import type { Run, Step } from "./types";

export type Habit = "check_first" | "update_early";
export type CommunicationStudy = {
  habits: ReadonlyMap<string, Habit>;
  applyPressure: boolean;
  response?: DemandStudy;
  // Offline delivery control. This cannot create an outgoing message.
  lostRequest?: string;
};

export type CommunicationTrace = {
  habit: Habit;
  demandDay: number | null;
  baseSlots: number;
  slots: number;
  draw: number;
};

// Key the draw to the request, never to the desired outcome or current mood.
// A change in the order of the cast or the number of emails cannot reroll it.
function fraction(calendar: string, request: string, sender: string, reader: string) {
  let h = 2166136261;
  for (const ch of JSON.stringify(["communication-v1", calendar, request, sender, reader]))
    h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return (h >>> 0) / 4294967296;
}

type Check = Pick<Step, "actor" | "day"> & { answer?: Step["answer"] };

// Only a past, directed ledger entry paired with its delivered notice counts.
// Today's mail and the sender's private reasons are not communication history.
function lastDemand(path: Run, reader: Check, sender: string, request: string) {
  let last: number | null = null;
  for (const s of path.steps) {
    if (s.actor !== reader.actor || s.day >= reader.day || s.day <= (last ?? 0)) continue;
    if (
      s.viewChanges?.some(
        (c) =>
          c.kind === "pressure" &&
          c.day === s.day &&
          c.partner === sender &&
          c.request !== request &&
          s.notices?.some((n) => n.demand && n.request === c.request && n.from === sender && n.sent < s.day),
      )
    )
      last = s.day;
  }
  return last;
}

export function communicationDecision(path: Run, reader: Check, calendar: string, study: CommunicationStudy) {
  const { actor, answer } = reader;
  const habit = study.habits.get(actor);
  if (!habit || answer?.kind !== "hold" || answer.sender === actor) return;
  const { sender, request } = answer;
  const demandDay = lastDemand(path, reader, sender, request);
  const baseSlots = habit === "check_first" ? 2 : 4;
  const adjustment = study.response
    ? demandEffect(path, actor, sender, reader.day, study.response, request)
    : -Number(demandDay !== null);
  const slots = baseSlots + (study.applyPressure ? adjustment : 0);
  const draw =
    study.response?.graded?.update(actor, sender, request) ?? fraction(calendar, request, sender, actor);
  const communication: CommunicationTrace = { habit, demandDay, baseSlots, slots, draw };
  // No urgency votes. Keep this trace on the reader's private decision.
  return { send: draw < slots / 6, basis: [], communication };
}
