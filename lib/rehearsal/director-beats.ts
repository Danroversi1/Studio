import type { SimEvent } from "../sim/data";
import { stepToPoints, type Basis, type SimSettings } from "../sim/rules";
import type { ReleaseSetup } from "./release-sequence";
import { DAYS, type Seed, type Run, type Step } from "./types";

export const READINGS = {
  responsibility: "Personal responsibility",
  threat: "Threat",
  opportunity: "Opportunity",
  doubt: "Reason to doubt",
} as const;

export type BeatLink = {
  actor: string;
  concern: string;
  reading: keyof typeof READINGS;
  detail?: string;
};

// Same provenance as a director world event, without creating a sim_event,
// inventing a source, parsing motives or putting text in anyone else's feed.
export type DirectorBeat = Pick<SimEvent, "id" | "day"> & {
  origin: Extract<SimEvent["origin"] & ReleaseSetup["deadline"]["origin"], "director">;
  basis: Extract<Basis, "fiction">;
  text: string;
  actors: string[];
  intensity: SimSettings["intensity"];
  links?: BeatLink[];
};

export type SavedBeats = { beats: DirectorBeat[]; version: number };
export type BeatChange = { add: DirectorBeat } | { remove: string };

// Use the same bounded steps as World. A private reading is the director’s
// hypothetical premise. It never passes for evidence of blame or intent.
export function impact(intensity: DirectorBeat["intensity"], reading?: BeatLink["reading"]) {
  const points = (steps: number) => stepToPoints(steps, 2);
  switch (reading) {
    case "responsibility": return { stress: points(intensity), happiness: points(-intensity) };
    case "doubt": return { stress: points(intensity), happiness: 0 };
    case "opportunity": return { stress: points(intensity - 1), happiness: points(intensity) };
    default: return { stress: points(intensity), happiness: points(1 - intensity) };
  }
}

// Only the actor's own link may travel into their perspective. The director
// sees every participant in the event header, and private readings underneath.
export function forParticipant(beat: DirectorBeat, actor: string): DirectorBeat {
  const { links, ...shared } = beat;
  const own = links?.find(l => l.actor === actor);
  return own ? { ...shared, links: [own] } : shared;
}

export function privateReading(step: Step) {
  const link = step.directorBeats?.[0]?.links?.find(l => l.actor === step.actor);
  if (!link || step.goal?.concern !== link.concern) return [];
  return [
    "Director’s reading · " + READINGS[link.reading] + (link.detail ? " · " + link.detail : ""),
    "Concern · " + step.goal.aim,
    ...(step.goal.stake ? ["Stake · " + step.goal.stake] : []),
    ...(step.goal.commitment ? ["Commitment · " + step.goal.commitment] : []),
  ];
}

// Re-check the active cast on reload. Preserve a stale beat for the director
// to inspect and remove, without silently retargeting any of its participants.
export function playableBeats(seed: Seed, beats: DirectorBeat[]) {
  return beats.filter(b => !validateBeats(seed, [b]));
}

export function validateBeats(seed: Seed, beats: DirectorBeat[], days = DAYS) {
  const ids = new Set<string>();
  const recipients = new Set<string>();
  for (const b of beats) {
    if (!b || typeof b.id !== "string" || !b.id || ids.has(b.id) || b.origin !== "director" || b.basis !== "fiction")
      return "Each event must be a distinct fictional director beat.";
    ids.add(b.id);
    if (typeof b.text !== "string" || !b.text.trim() || b.text.length > 600) return "Describe the event in 1–600 characters.";
    if (!Number.isSafeInteger(b.day) || b.day < seed.day || b.day >= seed.day + days)
      return "Choose a day inside this rehearsal.";
    if (![1, 2, 3].includes(b.intensity)) return "Choose an impact.";
    if (!Array.isArray(b.actors) || !b.actors.length) return "Choose at least one character.";
    for (const id of b.actors) {
      const actor = seed.actors.find(a => a.id === id);
      if (!actor) return "Choose someone in this cast.";
      if (b.day === seed.day && actor.scored)
        return actor.name + " already has an approved score that day. Choose a later day.";
      const key = b.day + "/" + id;
      if (recipients.has(key)) return actor.name + " already has a director beat that day. Combine the events or choose another day.";
      recipients.add(key);
    }
    if (b.links !== undefined && !Array.isArray(b.links)) return "Check the character readings.";
    const linked = new Set<string>();
    for (const link of b.links ?? []) {
      if (!link || !b.actors.includes(link.actor) || linked.has(link.actor))
        return "Choose at most one reading for each participant.";
      linked.add(link.actor);
      if (typeof link.reading !== "string" || !Object.hasOwn(READINGS, link.reading))
        return "Choose how this person reads the event.";
      if (link.detail !== undefined && (typeof link.detail !== "string" || !link.detail.trim() || link.detail.length > 160))
        return "Keep the connection to 1–160 characters or leave it blank.";
      const actor = seed.actors.find(a => a.id === link.actor)!;
      const issue = actor.concerns.find(c => c.id === link.concern);
      if (!issue || issue.intensity - (b.day - seed.day) * issue.fade <= 0)
        return "Choose an active concern for " + actor.name + " on day " + b.day + ".";
    }
  }
  return "";
}

// A director can deliberately develop a quiet reaction, even if it didn't
// trigger a scene or a threshold crossing in the automatic shortlist.
export function directedPaths(run: Run, seed: Seed) {
  return (seed.directorBeats ?? []).map(b => {
    const steps = run.steps.filter(s => s.day === b.day && b.actors.includes(s.actor));
    const name = (id: string) => seed.actors.find(a => a.id === id)!.name;
    return {
      day: b.day, actor: b.actors[0],
      question: "Director beat · " + b.text,
      stakes: steps.flatMap(s => s.goal ? [{ name: name(s.actor), kind: s.goal.kind, aim: s.goal.aim }] : []),
      followUps: b.actors.slice(1).map(actor => ({ actor, day: b.day })),
    };
  });
}
