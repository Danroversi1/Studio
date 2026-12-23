import type { Outcome } from "./route-experience";
import type { Move } from "./route-policy";
import type { Seed, Step } from "./types";

type Note = { day: number; partner: string };
export type RouteNote = Note & (
  | { type: "outcome"; fromDay: number; move: Move; outcome: Outcome; delta: number }
  | { type: "choice"; proposed: Move; chosen: Move }
  | { type: "booking"; due: number }
  | { type: "attendance"; act: "together" | "cancelled" | "withdrawn" }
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
    } else if (note.type === "attendance") {
      if (note.act === "together") {
        met.push(partner);
        actions.push(who + " and " + partner + " spent the planned time together.");
      } else if (note.act === "cancelled") actions.push(who + " cancelled the plans with " + partner + ".");
      else if (note.act === "withdrawn") actions.push(partner + " cancelled the plans with " + who + ".");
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
