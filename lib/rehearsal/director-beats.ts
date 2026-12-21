import type { SimEvent } from "../sim/data";
import { stepToPoints, type Basis, type SimSettings } from "../sim/rules";
import type { ReleaseSetup } from "./release-sequence";
import { DAYS, type Seed, type Run } from "./types";

// Same provenance as a director world event, without creating a sim_event,
// inventing a source, parsing motives or putting text in anyone else's feed.
export type DirectorBeat = Pick<SimEvent, "id" | "day"> & {
  origin: Extract<SimEvent["origin"] & ReleaseSetup["deadline"]["origin"], "director">;
  basis: Extract<Basis, "fiction">;
  text: string;
  actors: string[];
  intensity: SimSettings["intensity"];
};

export function impact(intensity: DirectorBeat["intensity"]) {
  // The moderate Phase 4 scale. Strong reproduces the +3 / −2 crash exercise.
  return { stress: stepToPoints(intensity, 2), happiness: stepToPoints(1 - intensity, 2) };
}

export function validateBeats(seed: Seed, beats: DirectorBeat[]) {
  const ids = new Set<string>();
  const recipients = new Set<string>();
  for (const b of beats) {
    if (!b.id || ids.has(b.id) || b.origin !== "director" || b.basis !== "fiction")
      return "Each event must be a distinct fictional director beat.";
    ids.add(b.id);
    if (!b.text.trim() || b.text.length > 600) return "Describe the event in 1–600 characters.";
    if (!Number.isSafeInteger(b.day) || b.day < seed.day || b.day >= seed.day + DAYS)
      return "Choose a day inside this rehearsal.";
    if (![1, 2, 3].includes(b.intensity)) return "Choose an impact.";
    if (!b.actors.length) return "Choose at least one character.";
    for (const id of b.actors) {
      const actor = seed.actors.find(a => a.id === id);
      if (!actor) return "Choose someone in this cast.";
      if (b.day === seed.day && actor.scored)
        return actor.name + " already has an approved score that day. Choose a later day.";
      const key = b.day + "/" + id;
      if (recipients.has(key)) return actor.name + " already has a director beat that day. Combine the events or choose another day.";
      recipients.add(key);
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
