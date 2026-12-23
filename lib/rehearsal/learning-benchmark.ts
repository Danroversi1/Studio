// Offline only. No archived readings, pre-scored lessons or provider adapter.
import { createHash } from "node:crypto";
import { isDeepStrictEqual as same } from "node:util";
import { enact } from "./aftermath";
import type { DecisionAudit } from "./decision";
import type { Lesson } from "./learning";
import { calendars, learningFixture } from "./learning-fixture";
import { rehearsalRetests } from "./retest-schedule";
import type { Seed, Step } from "./types";

export const required = 7;
const days = 30;
const calendarDays = Array.from({ length: days }, (_, i) => i + 1);
const digest = (input: unknown) => createHash("sha256").update(JSON.stringify(input)).digest("hex");
type Control = Pick<DecisionAudit, "omitLesson" | "ignorePreferencesAt" | "goals">;
type Decision = DecisionAudit["decisions"][number];
type Act = { request: string; verb: string; partner?: string };
type Opportunity = Decision & { act: Act; stress: number; goal?: string; trigger?: string };
type Evenings = Map<number, string[]>;
const key = (actor: string, day: number) => JSON.stringify([actor, day]);

// A dispatch, inbox response or follow-up must actually be on the actor's
// step. No intentions, hypothetical probes, wording or numeric scores count.
function performed(step: Step, d: Decision): Act {
  if (d.kind === "dispatch" && step.dispatch) {
    const { request, kind, recipient } = step.dispatch;
    return { request, verb: kind, partner: recipient };
  }
  if (d.kind === "answer" && step.answer) {
    const { request, kind, sender } = step.answer;
    return { request, verb: kind, partner: sender };
  }
  if (d.kind === "nextMove" && step.nextMove) {
    const { request, recipient } = step.nextMove;
    return { request, verb: d.action, partner: recipient };
  }
  throw Error("Unperformed choice in decision audit");
}

function play(opening: Seed, learning: boolean, control: Control = {}) {
  const seed = structuredClone(opening);
  const audit: DecisionAudit = { ...control, lessons: [], decisions: [] };
  const evenings: Evenings = new Map();
  const { path } = enact(seed, {
    learning, audit, elapsedDays: days,
    recordEncounter(scene, frame, witnesses) {
      if (frame.kind !== "home") return;
      if (evenings.has(scene.day)) throw Error("Duplicate evening");
      // Use the acts exposed to the two witnesses, excluding unstated stakes,
      // outlooks, private explanations, thread indices and director questions.
      evenings.set(scene.day, [frame.other, frame.hub, ...witnesses.map(w => w.visible)]);
    },
  });
  const steps = new Map(path.steps.map(s => [key(s.actor, s.day), s]));
  if (!same(opening, seed) || !seed.actors.length || steps.size !== days * seed.actors.length ||
      steps.size !== path.steps.length || seed.actors.some(a => calendarDays.some(n => !steps.has(key(a.id, n)))))
    throw Error("Incomplete or modified rehearsal");
  const moves = new Map<string, Opportunity>();
  for (const d of audit.decisions) {
    const id = key(d.choice.actor, d.choice.day);
    const step = steps.get(id);
    if (!step || moves.has(id) || (!learning && d.choice.lessons.length))
      throw Error("Ambiguous decision history");
    moves.set(id, { ...d, act: performed(step, d), stress: step.stress, goal: step.goal?.concern,
      trigger: step.nextMove?.receipt });
  }
  // Independent delivery log. Never feed the evaluator's knowledge to a character.
  const cases = rehearsalRetests(seed, path);
  const deliveries = cases.flatMap(c => c.deliveries.map(r => ({
    ...r, status: c.status, observation: JSON.stringify(["receipt", r.actor, r.outcome]),
  })));
  return { path, moves, evenings, deliveries, requests: cases.flatMap(c => c.requests), lessons: audit.lessons };
}
type Arm = ReturnType<typeof play>;

// Hold opportunity, prior, eligible contact, contextual costs and draws fixed.
// An absent action in the other arm could simply be a downstream consequence.
function context(d: Opportunity) {
  const { id, day, actor, situation, recipient, before, draw, tieOrder } = d.choice;
  return { id, day, actor, situation, recipient, before, draw, tieOrder, fact: d.fact, request: d.act.request,
    kind: d.kind, route: d.route, trigger: d.trigger, stress: d.stress, goal: d.goal,
    delta: d.contextDelta, urgency: d.urgency };
}

function matched(a: Opportunity, b?: Opportunity): b is Opportunity {
  return !!b && !a.choice.explore && !b.choice.explore && !a.lapse && !b.lapse && same(context(a), context(b));
}

function restores(arm: Arm, on: Opportunity, off: Opportunity) {
  const move = arm.moves.get(key(on.choice.actor, on.choice.day));
  return matched(on, move) && same(move.act, off.act) && move.action === off.action;
}

function priorActs(arm: Arm, day: number) {
  return [...arm.moves].filter(([, m]) => m.choice.day < day).map(([id, m]) => [id, m.act]);
}

// Evenings precede end-of-day lab decisions. A shifted date counts as one
// missed meeting and one new meeting, never as two passing seeds.
export function differentEvenings(on: Evenings, off: Evenings, after = 0, ...controls: Evenings[]) {
  return calendarDays.filter(day =>
    day > after && !same(on.get(day), off.get(day)) &&
    controls.every(c => same(c.get(day), off.get(day))));
}

type Trace = {
  actor: string; day: number; kind: Decision["kind"]; from: string; to: string;
  situation: string; observation: string; creditedRequest: string; deliveredRequest: string;
  decision: string;
  tied: boolean; lessonDay: number; requestDay: number; receipt: string;
  reward: number; delta: number; evenings: number[];
  before: Decision["choice"]["before"]; after: Decision["choice"]["after"];
  finding?: "wrong request" | "capacity transfer";
};

// Verify both ends independently against the simulated lab calendar. A
// nonexistent choice is an audit error, not a character misunderstanding.
export function checkCredit(ledger: Pick<Arm, "requests" | "deliveries">, lesson: Lesson) {
  const source = ledger.requests.find(r => r.id === lesson.decision && r.actor === lesson.actor &&
    r.day === lesson.decisionDay && r.day < lesson.day);
  const receipt = ledger.deliveries.find(r => r.observation === lesson.observation &&
    r.actor === lesson.actor && r.day === lesson.day);
  if (!source || !receipt || !ledger.requests.some(r => r.id === receipt.request &&
      r.actor === receipt.actor && r.day < receipt.day)) throw Error("Missing witnessed request or delivery");
  return { receipt, wrong: receipt.request !== source.id };
}

export function measure(seed: Seed) {
  if (seed.day !== 1 || seed.experience || seed.afterSend || seed.mistakeSeed)
    throw Error("Use the ordinary opening and native learning rule");
  const on = play(seed, true), off = play(seed, false);
  const traces: Trace[] = [];
  let matchedPicks = 0, exercised = 0, flips = 0;
  for (const [id, move] of on.moves) {
    const baseline = off.moves.get(id);
    if (!matched(move, baseline)) continue;
    matchedPicks++;
    const { actor, day, situation, lessons, before } = move.choice;
    if (!lessons.length || same(before, move.choice.after)) continue;
    exercised++;
    if (move.action === baseline.action || same(move.act, baseline.act)) continue;
    // Restore the prior for just this one decision. Keep all observations,
    // all earlier decisions and every other use of the same preferences.
    const isolated = play(seed, true, { ignorePreferencesAt: { actor, day } });
    if (!restores(isolated, move, baseline)) continue;
    flips++;
    for (const lesson of on.lessons) {
      const { observation, decisionDay, reward, delta } = lesson;
      if (!lessons.includes(observation) || lesson.actor !== actor || lesson.situation !== situation ||
          lesson.reason !== "updated" || !delta || lesson.day >= day || !decisionDay ||
          decisionDay >= lesson.day || reward == null) continue;
      const { receipt, wrong } = checkCredit(on, lesson);
      // Remove the update at its source, recompute later updates and check
      // that the original receipt and decision opportunity still exist.
      const minus = play(seed, true, { omitLesson: observation });
      if (!restores(minus, move, baseline) || !minus.deliveries.some(r => same(r, receipt)) ||
          !same(priorActs(on, day), priorActs(minus, day))) continue;
      const evenings = differentEvenings(on.evenings, off.evenings, day, isolated.evenings, minus.evenings);
      const tied = before[move.action] === before[baseline.action];
      // A capacity refusal is external to the requester's skill. Penalizing
      // a subsequent private check is a suspect transfer, not proof of motive.
      const transfer = receipt.status === "declined" && delta < 0 && lesson.action === "verify" &&
        move.kind === "dispatch" && baseline.act.verb === "audit" && move.action !== "verify";
      traces.push({
        actor, day, kind: move.kind, from: baseline.act.verb, to: move.act.verb, tied,
        situation, observation, creditedRequest: lesson.decision, deliveredRequest: receipt.request,
        decision: move.choice.id,
        lessonDay: lesson.day, requestDay: decisionDay, receipt: receipt.status, reward, delta, evenings,
        before, after: move.choice.after,
        finding: wrong ? "wrong request" : transfer ? "capacity transfer" : undefined,
      });
    }
  }
  const changed = differentEvenings(on.evenings, off.evenings);
  return {
    seed: seed.anchor, input: digest(seed), lessons: on.lessons.length, matchedPicks, exercised, flips, traces,
    homeOn: on.evenings.size, homeOff: off.evenings.size, changed,
    eveningChanges: changed.map(day => ({ day, on: on.evenings.get(day) ?? null, off: off.evenings.get(day) ?? null })),
    passed: traces.some(t => t.evenings.length > 0),
  };
}

export type Measurement = ReturnType<typeof measure>;

export function verdict(rows: Measurement[]) {
  if (rows.length !== calendars.length || rows.some((r, i) =>
    r.seed !== calendars[i] || r.input !== digest(learningFixture(calendars[i]))))
    throw Error("Expected all ten registered calendars in order");
  const passing = rows.filter(r => r.passed).length;
  return { passing, passed: passing >= required };
}

export function benchmark() {
  const worlds = calendars.map(learningFixture);
  const fingerprint = digest(worlds);
  const rows = worlds.map(measure);
  // Post-hoc diagnostic only. Remove one fictional deadline from BOTH arms.
  // This cannot replace a primary row or change the verdict.
  const diagnostic = worlds.map(seed => measure({
    ...seed, directorBeats: seed.directorBeats!.filter(b => b.id !== "booking-10"),
  }));
  return { fingerprint, rows, ...verdict(rows), diagnostic };
}


// Reuse the same execution, opportunity matching and replay checks in the
// offline goal experiment. The original score and its diagnostics stay separate.
export const comparison = { play, matched, restores, priorActs, digest };
