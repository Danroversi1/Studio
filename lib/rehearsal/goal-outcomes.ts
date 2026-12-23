// Director-only, after all four runs. No rewards, private beliefs or judge
// decisions enter this comparison. Taking up a check does not establish a verdict.
import type { Aim } from "./goal-judge";
import { DAYS, type Run, type Step } from "./types";

type Evidence = { partner: string; request: string; day: number } | null;
export type GoalOutcome = {
  outcome: "helped" | "hurt" | "unchanged" | "unknown";
  reason: string;
  on?: Evidence;
  off?: Evidence;
};

function delivered(steps: Step[], sent: Step, reader: string) {
  const d = sent.dispatch;
  if (!d || !reader || sent.actor === reader || d.recipient !== reader ||
      (d.kind !== "share" && d.kind !== "challenge")) return false;
  const copies = steps.flatMap(s => (s.inbox ?? []).filter(m => m.request === d.request).map(m => ({ s, m })));
  return copies.length === 1 && copies[0].s.actor === reader && copies[0].s.day === sent.day + 1 &&
    copies[0].m.sender === sent.actor && copies[0].m.sent === sent.day && copies[0].m.inReplyTo === d.inReplyTo;
}

// undefined means the observation is incomplete or ambiguous. null means a
// complete record with no qualifying event for this particular request.
function progress(aim: Aim, actor: string, request: string, day: number, { steps }: Run): Evidence | undefined {
  const person = steps.filter(s => s.actor === actor && s.day === day);
  if (person.length !== 1) return;
  for (const name of new Set(steps.map(s => s.actor))) {
    const dates = steps.filter(s => s.actor === name).map(s => s.day);
    if (dates.length !== DAYS || new Set(dates).size !== DAYS ||
        dates.some(d => !Number.isInteger(d) || d < 1 || d > DAYS)) return;
  }
  const { dispatch, answer } = person[0];
  const sends = steps.filter(s => s.dispatch?.request === request);
  if (sends.length !== 1) return;
  const sent = sends[0];
  if (aim === "independent" && dispatch?.request === request) {
    if (dispatch.kind !== "share" && dispatch.kind !== "challenge") {
      const outside = steps.some(s => s.answer?.request === request || s.inbox?.some(m => m.request === request) ||
        (s.actor !== actor && s.observations?.some(r => r.request === request && r.kind === "checked")));
      return dispatch.recipient || outside ? undefined : null;
    }
    const reader = dispatch.recipient;
    if (!reader || !delivered(steps, sent, reader)) return;
    const replies = steps.filter(s => s.answer?.request === request);
    if (replies.length !== 1) return;
    const reply = replies[0];
    if (reply.actor !== reader || reply.answer?.sender !== actor || reply.day <= day + 1 || reply.day > DAYS) return;
    const checks = steps.flatMap(s => (s.observations ?? [])
      .filter(r => r.request === request && r.kind === "checked").map(r => ({ s, r })));
    if (reply.answer.kind !== "hold") return checks.length ? undefined : null;
    if (checks.length !== 1) return;
    const { s, r } = checks[0];
    if (s.actor !== reader || r.actor !== reader || r.actionDay !== reply.day ||
        r.day !== s.day || s.day !== reply.day + 1 || s.day > DAYS) return;
    return { partner: reader, request, day: s.day };
  }
  if (aim === "advice" && answer?.request === request) {
    const partner = answer.sender;
    if (sent.actor !== partner || sent.day + 1 >= day || !delivered(steps, sent, actor)) return;
    const examples = steps.filter(s => s.dispatch?.inReplyTo === request);
    if (answer.kind !== "ask") return examples.length ? undefined : null;
    if (examples.length !== 1) return;
    const next = examples[0], id = next.dispatch?.request;
    if (!id || id === request || next.actor !== partner || next.day <= day + 1 || next.day >= DAYS ||
        !delivered(steps, next, actor)) return;
    const asks = steps.flatMap(s => s.actor === partner && s.day === day + 1
      ? (s.feedback ?? []).filter(f => f.request === request && f.from === actor && f.sent === day && !f.kind) : []);
    if (asks.length === 1) return { partner, request: id, day: next.day + 1 };
  }
}

export function evaluateGoal(aim: Aim, actor: string, request: string, day: number,
  on: Run, off: Run, isolated: Run, minus: Run): GoalOutcome {
  if (!actor || !request || !Number.isInteger(day) || day < 1 || day + 3 > DAYS)
    return { outcome: "unknown", reason: "Insufficient time for a linked result." };
  const [a, b, c, d] = [on, off, isolated, minus].map(run => progress(aim, actor, request, day, run));
  if (a === undefined || b === undefined || c === undefined || d === undefined)
    return { outcome: "unknown", reason: "No complete, unambiguous measure for this choice and aim." };
  if (JSON.stringify(c) !== JSON.stringify(b) || JSON.stringify(d) !== JSON.stringify(b))
    return { outcome: "unknown", reason: "Both replays must restore the control evidence." };
  return {
    outcome: !!a === !!b ? "unchanged" : a ? "helped" : "hurt", on: a, off: b,
    reason: !a && !b ? "Neither arm recorded the goal milestone for this request."
      : aim === "independent" ? "Another reader set aside work for a linked check by day 30. Its verdict is unknown."
      : "A requested second example reached the reader by day 30. Agreement is unknown.",
  };
}
