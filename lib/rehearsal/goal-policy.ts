// One ephemeral book per offline run. Every input is an observed act or a
// receipt from the existing engine. No part of this book is serialized on Seed.
import type { DecisionAudit, DecisionFact, Route } from "./decision";
import type { Action, Lesson, Values } from "./learning";
import type { RetestCase, RetestRequest } from "./retests";
import type { Actor, Seed, Step } from "./types";
import type { RelationshipFrame } from "./frames";
import { judge, movementForGoal, objective, type Family, type Signal, type Aim } from "./goal-judge";

type Evidence = {
  actor: string; concern: string; decision: string; decisionDay: number; day: number;
  observation: string; family: Family; signal: Signal; route: Route | "request" | "meeting";
  action: Action | "plan" | "probe"; request: string; partner?: string;
};
export type Credit = Evidence & {
  aim: Aim; intensity: number; committed: boolean; weight: number; delta: number;
  progress: number; confidence: number; reason: string; applied: "updated" | "limited" | "abstained" | "omitted" | "off";
};
const round = (n: number) => Math.round(n * 1e9) / 1e9;
const key = (...parts: unknown[]) => JSON.stringify(parts);
export type AgendaPick = {
  actor: string; day: number; prior: Record<string, number>; adjusted: Record<string, number>;
  selected: string; lessons: string[];
};
export type MeetingResult = "time-offered" | "test-offered" | "deferred";

export function goalPolicy(seed: Seed, enabled: boolean, control: Pick<DecisionAudit, "omitLesson"> & {
  ignoreInitiativeAt?: { actor: string; day: number };
}) {
  const credits: Credit[] = [];
  const agenda: AgendaPick[] = [];
  const seen = new Set<string>();
  const movement = new Map<string, number>();
  const ignored = (actor: string, day: number) =>
    control.ignoreInitiativeAt?.actor === actor && control.ignoreInitiativeAt.day === day;

  function observe(e: Evidence) {
    const pressure = seed.actors.find(a => a.id === e.actor)?.concerns.find(c => c.id === e.concern);
    const instant = e.route === "meeting";
    if (!pressure || !e.observation || !e.decision || !Number.isInteger(e.day) || !Number.isInteger(e.decisionDay) ||
        e.decisionDay < seed.day || e.day >= seed.day + 30 || (instant ? e.day !== e.decisionDay : e.day <= e.decisionDay) ||
        seen.has(e.observation)) throw Error("Invalid or duplicate personal outcome");
    seen.add(e.observation);
    // A control-only reachability scan needs the opportunity and the date,
    // never a rating, a settlement interpretation or a learned adjustment.
    if (!enabled) {
      credits.push({ ...e, aim: "unmapped", intensity: 0, committed: false, progress: 0,
        confidence: 0, reason: "Unrated", weight: 0, delta: 0, applied: "off" });
      return;
    }
    const aim = objective(pressure.test);
    const intensity = Math.max(0, pressure.intensity - (e.decisionDay - seed.day) * pressure.fade);
    const committed = !!pressure.commitment?.trim();
    const rating = judge(aim, e.family, e.signal);
    const account = key(e.actor, e.concern);
    const spent = movement.get(account) ?? 0;
    const change = movementForGoal(intensity, committed, rating, spent);
    const delta = e.observation !== control.omitLesson ? change.delta : 0;
    movement.set(account, round(spent + Math.abs(delta)));
    const applied = e.observation === control.omitLesson ? "omitted" :
      !rating.confidence || !rating.progress || !intensity ? "abstained" : delta ? "updated" : "limited";
    credits.push({ ...e, aim, intensity, committed, ...rating, weight: change.weight, delta, applied });
  }

  function lab(request: RetestRequest, fact: DecisionFact, status: RetestCase["status"]) {
    if (status === "pending" || request.actor !== fact.actor || request.subject !== fact.subject)
      throw Error("Unmatched lab receipt");
    observe({ actor: fact.actor, concern: fact.concern, decision: request.id, decisionDay: request.day,
      request: request.id, day: fact.day, observation: fact.id, family: "retest", signal: status,
      route: "request", action: "verify" });
  }

  // A same-scene answer has explicit turn order. It is reserved for the
  // person who made that request and can only affect a subsequent day.
  function meeting(frame: RelationshipFrame, lead: Step, result: MeetingResult) {
    const { kind, other, hub, concern } = frame;
    const peer = kind === "research", family = peer ? "probe" : "plan";
    if (lead.actor !== other || lead.goal?.concern !== concern || lead.goal.tactic !== family ||
        (peer ? result === "time-offered" : result === "test-offered")) throw Error("Invalid witnessed answer");
    const decision = key("meeting", other, hub, concern, lead.day);
    observe({ actor: other, concern, decision, decisionDay: lead.day, day: lead.day,
      observation: key("answer", decision, result), family, signal: result, route: "meeting",
      action: family, request: decision, partner: hub });
  }

  function exchange(step: Step, decisions: DecisionAudit["decisions"], history: Step[]) {
    for (const r of step.observations ?? []) {
      const prior = history.find(s => s.actor === r.actor && s.day === r.actionDay);
      const act = prior?.dispatch ?? prior?.answer;
      const pick = decisions.find(d => d.choice.actor === r.actor && d.choice.day === r.actionDay);
      if (!act || r.request !== act.request || r.actor !== step.actor || r.day !== step.day || !pick ||
          pick.kind === "nextMove") throw Error("Exchange feedback lacks an executed act");
      observe({ actor: r.actor, concern: pick.fact.concern, decision: pick.choice.id,
        decisionDay: r.actionDay, day: r.day, observation: r.id, family: act.kind, signal: r.kind,
        route: pick.route, action: pick.action, request: r.request, partner: pick.choice.recipient });
    }
  }

  // Match the concrete action, not just its internal verb. A failed request
  // for outside help cannot erode private audit or inbox-check preferences.
  function lessons(actor: string, concern: string, route: Route, day: number, prior: Values): Lesson[] {
    const values = { ...prior };
    const result: Lesson[] = [];
    for (const c of credits) {
      if (c.actor !== actor || c.concern !== concern || !c.delta || c.day >= day ||
          c.action === "probe" || c.action === "plan" || (c.route !== "request" && c.route !== route) ||
          (c.route === "request" && route === "reader")) continue;
      const before = values[c.action];
      if (before == null) continue;
      const after = Math.min(1, Math.max(-1, round(before + c.delta)));
      if (after === before) continue;
      values[c.action] = after;
      result.push({ actor, situation: concern, action: c.action, observation: c.observation, decision: c.decision,
        decisionDay: c.decisionDay, day: c.day, before, after, reward: c.progress, confidence: c.confidence,
        delta: round(after - before), reason: "updated", cause: c.reason });
    }
    return result;
  }

  // Keep the ordinary concern scores, including attention, inertia and ties.
  // Only a repeat initiative with the same partner can draw on an answer.
  function priorities(person: Actor, day: number, ranked: [string, number][]) {
    const prior = Object.fromEntries(ranked);
    const adjusted = { ...prior };
    const lessons: string[] = [];
    for (const c of credits) {
      if (c.route !== "meeting" || c.actor !== person.id || !c.delta || c.day >= day ||
          !Object.hasOwn(prior, c.concern) || ignored(person.id, day) ||
          seed.intentPolicy?.moves.some(m => m.actor === person.id && m.concern === c.concern && m.tactic === "pause") ||
          !seed.relationships?.frames.some(f => f.other === person.id && f.hub === c.partner && f.concern === c.concern))
        continue;
      adjusted[c.concern] = round(adjusted[c.concern] + 100 * c.delta);
      lessons.push(c.observation);
    }
    const selected = ranked.map(([id]) => id).sort((a,b) => adjusted[b] - adjusted[a])[0];
    agenda.push({ actor: person.id, day, prior, adjusted, selected, lessons });
    return selected;
  }
  return { enabled, credits, agenda, lab, exchange, meeting, lessons, priorities };
}
export type GoalPolicy = ReturnType<typeof goalPolicy>;
