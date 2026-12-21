import type { Actor, Seed, Step } from "./types";
import type { ExchangeReceipt } from "./receipts";

// Local dramatic assumptions, never a clinical measure or a reward. Fear
// burden has already contributed to stress. Do not add the concerns again.
export function alertness(
  person: Pick<Actor, "threshold" | "restStress" | "restHappiness">,
  stress: number,
  happiness: number,
) {
  const span = Math.max(1, person.threshold - person.restStress);
  const pressure = (stress - person.restStress) / span;
  const mood = Math.max(-0.2, Math.min(0.2, (person.restHappiness - happiness) / 100));
  return Math.max(0, Math.min(1, pressure + mood));
}

export function waitWindow(person: Actor, step: Step) {
  const value = alertness(person, step.silence?.before ?? step.stress, step.happiness);
  return value >= 0.75 ? 1 : value >= 0.4 ? 2 : 3;
}

// An update can only be sent after delivery and a separate decision day.
// It ends the wait for contact without asking for another comparison.
export function feedbackKind(action: Step, step: Step) {
  const sent = action.dispatch;
  if (
    !sent?.recipient ||
    (sent.kind !== "share" && sent.kind !== "challenge") ||
    step.actor !== action.actor ||
    step.day <= action.day
  )
    return;
  let ack = false;
  for (const reply of step.feedback ?? []) {
    if (
      reply.from !== sent.recipient ||
      reply.request !== sent.request ||
      !Number.isSafeInteger(reply.sent) ||
      reply.sent <= action.day ||
      reply.sent >= step.day
    )
      continue;
    if (reply.kind === undefined) return "ask";
    if (reply.kind === "ack" && reply.sent >= action.day + 2) ack = true;
  }
  return ack ? "ack" : undefined;
}

// A message in the observer's inbox, never a partner's private action.
// A reminder already in transit cannot answer a later request.
export function answered(action: Step, step: Step) {
  const act = action.dispatch ?? action.answer;
  const other = action.answer?.sender ?? action.dispatch?.recipient;
  if (!act || !other || step.actor !== action.actor || step.day <= action.day) return false;
  if (
    action.answer?.kind === "ask" &&
    step.inbox?.some(
      (m) =>
        m.inReplyTo === act.request &&
        m.sender === other &&
        m.request !== act.request &&
        m.sent > action.day &&
        m.sent < step.day,
    )
  )
    return true;
  if (!action.answer) return !!feedbackKind(action, step);
  return !!step.notices?.some(
    (m) => m.from === other && m.request === act.request && m.sent > action.day && m.sent < step.day,
  );
}

type Wait = { action: Step; concern: string; points: number };
export type WaitingAlert = { receipt: ExchangeReceipt; step: Step; concern: string };

// Track only the added strain of waiting. The ordinary engine keeps its own
// news, burden, score and recovery path. A reply cannot erase any of that.
export function waitingStress(seed: Seed) {
  const people = new Map(seed.actors.map((a) => [a.id, a]));
  const open = new Map<string, Wait[]>();
  function beforeDecisions(step: Step) {
    const waiting = open.get(step.actor);
    if (!waiting?.length) return;
    const person = people.get(step.actor)!;
    const { cue } = step;
    const base = step.stress;
    const good = !!cue && cue.stress <= 0 && cue.happiness >= 0 && (cue.stress < 0 || cue.happiness > 0);
    let room = Math.max(0, person.threshold - 1 - step.stress);
    for (const w of waiting) {
      const reply = answered(w.action, step);
      const reassurance =
        cue?.concern === w.concern &&
        cue.effect === "lower" &&
        cue.stress <= 0 &&
        cue.happiness >= 0 &&
        person.concerns.some((c) => c.id === w.concern && c.kind === "Fear");
      const reason = reply ? "answer" : reassurance ? "reassurance" : good ? "good news" : null;
      // Only undo points actually added. Even a zero-recovery character
      // can stop worrying when an answer arrives.
      if (reason) {
        const drop = reply ? w.points : Math.ceil(w.points / 2);
        w.points -= drop;
        step.relief = { reason: step.relief?.reason ?? reason, drop: (step.relief?.drop ?? 0) + drop };
      } else {
        w.points -= Math.ceil((w.points * person.rate) / 100);
      }
      w.points = Math.min(room, Math.max(0, w.points));
      room -= w.points;
      step.stress += w.points;
    }
    if (step.stress !== base) step.waitingStrain = step.stress - base;
    open.set(
      step.actor,
      waiting.filter((w) => w.points > 0),
    );
  }

  function notice(step: Step, alerts: WaitingAlert[]) {
    if (!alerts.length) return;
    const person = people.get(step.actor)!;
    const before = step.stress;
    const value = alertness(person, before, step.happiness);
    const waitingDays = Math.min(...alerts.map((a) => step.day - a.receipt.actionDay));
    // A simultaneous group costs at most one alert. Allocate its actual
    // increment across threads so one answer can relieve only its own share.
    const rise = Math.max(0, Math.min(person.threshold - 1 - before, Math.round(2 + 8 * value)));
    const reading =
      value >= 0.75
        ? "I keep checking for an answer. How long can I afford to wait?"
        : value >= 0.4
          ? "The wait is starting to worry me. I still don’t know why."
          : "I’m still waiting. I can give this a little longer.";
    step.silence = { before, rise, waitingDays, reading };
    step.stress += rise;
    const waiting = open.get(step.actor) ?? [];
    alerts.forEach(({ step: action, concern }, i) => {
      const points = Math.floor(rise / alerts.length) + Number(i < rise % alerts.length);
      if (points) waiting.push({ action, concern, points });
    });
    open.set(step.actor, waiting);
  }

  return {
    beforeDecisions,
    notice,
    window: (s: Step) => waitWindow(people.get(s.actor)!, s),
    urgency: (s: Step) => alertness(people.get(s.actor)!, s.stress, s.happiness),
  };
}
