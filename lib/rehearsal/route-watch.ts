import type { Outcome } from "./route-experience";
import type { Move } from "./route-policy";
import type { Step } from "./types";
import type { DailySeed as Seed } from "./daily-seed";
import type { TrustChange } from "./trust-rules";
import type { Choice } from "./evening-choice";

type Cause = Extract<Choice, { move: "cancel" }>["reason"];
const reasons: Record<Cause, string> = {
  "another priority": "another priority",
  "a conflicting obligation": "a conflicting obligation",
  "I need more time": "a need for more time",
  "a separate plan": "separate plans",
  "my plans have changed": "a change of plans",
};
type Note = { day: number; partner: string };
export type RouteNote = Note & (
  | { type: "outcome"; fromDay: number; move: Move; outcome: Outcome; delta: number }
  | { type: "choice"; proposed: Move; chosen: Move }
  | { type: "booking"; due: number }
  | { type: "closing"; move: "accept" | "pause" }
  | { type: "reschedule"; next: number; act: "proposed" | "agreed" | "declined"; reason: Cause }
  | { type: "attendance"; act: "together" | "cancelled" | "withdrawn"; reason?: Cause }
  | { type: "trust"; change: TrustChange }
);

const move: Record<Move, string> = {
  ask: "asking for clarification", offer: "offering help", test: "proposing a test",
  challenge: "challenging the claim", plan: "proposing a time together",
  pursue: "making separate plans", pause: "holding back",
};
const result: Record<Outcome, string> = {
  together: "They spent the time together.", broken: "The agreed time was cancelled.",
  vague: "No specific time was given.", postponed: "The question was put off.",
  apart: "The reply was a separate plan.", renewed: "The other person raised another question.",
  "test-named": "A test was proposed.", silence: "No reply had arrived.",
};

const trust: Record<TrustChange, string> = {
  hurt: "Let down, but still taking their word.",
  eased: "A kept evening eased an earlier disappointment.",
  lost: "Let down too often. Now goes by the record, not their word.",
  restored: "Enough evenings kept to take their word again.",
};

// Project just the actor's own saved observations. Never infer attendance from
// a plan, a second conversation or the other person's private interpretation.
export function routeProjection(seed: Seed, step: Step, name: (id: string) => string,
  participants?: ReadonlySet<string>) {
  const actions: string[] = [], lessons: string[] = [], met: string[] = [];
  let plan: string | undefined;
  if (seed.routeLearning !== true) return { actions, lessons, met, plan };
  for (const note of step.routeNotes ?? []) {
    if (note.day !== step.day || note.partner === step.actor ||
        (participants && !participants.has(note.partner)) ||
        !seed.actors.some(a => a.id === note.partner)) continue;
    const partner = name(note.partner), who = name(step.actor);
    if (note.type === "booking" && note.due === step.day + 1) {
      const schedule = "Reserved time with " + partner + " for Day " + note.due + ".";
      plan = plan ? plan + " " + schedule : schedule;
    } else if (seed.routeVersion === 2 && note.type === "closing") {
      if (note.move === "accept") actions.push(who + " accepted the time " + partner + " proposed.");
      if (note.move === "pause") actions.push(who + " left the proposed time open.");
    } else if (seed.routeVersion === 2 && note.type === "reschedule" &&
        note.next === step.day + 1 && Object.hasOwn(reasons, note.reason)) {
      const date = "Day " + note.next;
      if (note.act === "proposed")
        actions.push(who + " asked " + partner + " to move the evening to " + date + ", citing " + reasons[note.reason] + ".");
      if (note.act === "agreed") actions.push(who + " agreed to move the evening with " + partner + " to " + date + ".");
      if (note.act === "declined") actions.push(who + " declined the change to " + date + ".");
    } else if (note.type === "attendance") {
      const why = seed.routeVersion === 2 && note.reason && Object.hasOwn(reasons, note.reason)
        ? ", citing " + reasons[note.reason] : "";
      if (note.act === "together") {
        met.push(partner);
        actions.push(who + " and " + partner + " spent the planned time together.");
      } else if (note.act === "cancelled") actions.push(who + " cancelled the plans with " + partner + why + ".");
      else if (note.act === "withdrawn") actions.push(partner + " cancelled the plans with " + who + why + ".");
    } else if (note.type === "trust" && seed.trustRules === true && Object.hasOwn(trust, note.change)) {
      lessons.push("With " + partner + " · " + trust[note.change]);
    } else if (note.type === "choice" && note.proposed !== note.chosen &&
        Object.hasOwn(move, note.proposed) && Object.hasOwn(move, note.chosen)) {
      plan = "Experience with " + partner + " changed the plan from " +
        move[note.proposed] + " to " + move[note.chosen] + ".";
    } else if (note.type === "outcome" && Number.isSafeInteger(note.fromDay) &&
        note.fromDay >= seed.day && note.fromDay <= step.day && Number.isFinite(note.delta) &&
        Object.hasOwn(move, note.move) && Object.hasOwn(result, note.outcome)) {
      const effect = note.delta > 0 ? "More inclined to repeat it." :
        note.delta < 0 ? "Less inclined to repeat it." : "Preference unchanged.";
      lessons.push("With " + partner + " · " + result[note.outcome] + " Day " + note.fromDay +
        " choice · " + move[note.move] + ". " + effect);
    }
  }
  return { actions, lessons, met, plan };
}
