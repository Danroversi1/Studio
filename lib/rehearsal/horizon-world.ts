// Same untreated agenda as route-play.world with one continuous elapsed clock.
// No second opening, repeated input feed, added invitations or extension edition.
import { isDeepStrictEqual as same } from "node:util";
import { enact } from "./aftermath";
import type { FrameKind } from "./frames";
import type { Arm } from "./exploration-play";
import type { Input } from "./route-fixture";
import type { World } from "./route-play";

export const days = 60;
export const originalDays = 30;

export function horizonWorld(input: Input, previous: World) {
  const { seed, objectives, delay } = input;
  if (seed.day !== 1 || !seed.actors.length || !seed.relationships) throw Error("Missing opening");
  const copy = structuredClone(seed);
  const meetings: { day: number; kind: FrameKind }[] = [];
  const { path } = enact(copy, { learning: false, elapsedDays: days, audit: { decisions: [], lessons: [] },
    recordEncounter(scene, frame) {
      if (meetings.some(m => m.kind === frame.kind && m.day === scene.day))
        throw Error("Duplicate meeting");
      meetings.push({ day: scene.day, kind: frame.kind });
    },
  });
  const keys = new Set(path.steps.map(s => JSON.stringify([s.actor, s.day])));
  if (!same(copy, seed) || keys.size !== path.steps.length || keys.size !== days * seed.actors.length)
    throw Error("Invalid agenda");
  for (const a of seed.actors) for (let d = 1; d <= days; d++)
    if (!keys.has(JSON.stringify([a.id, d]))) throw Error("Incomplete agenda");

  // Preserve the one-opening-per-frame rule even when the agenda has other
  // scenes. The delay is applied to the first invitation only, as in v5.
  const openings = seed.relationships.frames.flatMap(frame => {
    const first = path.scenes.find(s => s.perspective?.kind === frame.kind);
    return first ? [{ frame, day: first.day + delay[frame.kind] }] : [];
  });
  const w = { seed, objectives, steps: path.steps, openings };
  const start = { ...w, steps: w.steps.filter(s => s.day <= originalDays),
    openings: openings.filter(o => o.day - delay[o.frame.kind] <= originalDays) };
  if (!same(start, previous)) throw Error("Agenda prefix drift");

  const count = (kind: FrameKind, late: boolean) =>
    meetings.filter(m => m.kind === kind && (m.day > originalDays) === late).length;
  const agenda = {
    actorDays: keys.size, lastDay: path.steps.at(-1)!.day,
    lastPotentialReturn: Math.max(0, ...openings.map(o => o.day + 7)),
    firstResearch: count("research", false), firstHome: count("home", false),
    lateResearch: count("research", true), lateHome: count("home", true),
    lateInputs: seed.exposures.filter(e => e.day > originalDays && e.day <= days).length,
    lateCues: w.steps.filter(s => s.day > originalDays && s.cue).length,
    // Potential windows, before checking blocks, missing replies or settlement.
    lateWindows: openings.flatMap(o => [0, 1, 3, 7].map(n => o.day + n))
      .filter(d => d > originalDays && d <= days).length,
  };
  return { w, agenda };
}

export function verifyPrefix(arm: Arm, reference: Arm) {
  const prefix = {
    choices: arm.choices.filter(c => c.act.day <= originalDays),
    acts: arm.acts.filter(a => a.day <= originalDays),
    receipts: arm.receipts.filter(r => r.day <= originalDays),
    updates: arm.updates.filter(u => u.day <= originalDays),
    visits: arm.visits.filter(v => v.day <= originalDays),
  };
  if (!same(prefix, reference)) throw Error("Action prefix drift");
}

export function lateActions(arm: Arm) {
  const later = arm.acts.filter(a => a.day > originalDays);
  const meetings = (kind: FrameKind) => new Set(later.filter(a => a.kind === kind).map(a => a.day)).size;
  return { research: meetings("research"), home: meetings("home"), acts: later.length,
    choices: arm.choices.filter(c => c.act.day > originalDays && c.eligible && c.visible).length,
    observations: arm.receipts.filter(r => r.day > originalDays).length,
    lessons: arm.updates.filter(u => u.day > originalDays && u.delta).length,
    attendanceActions: arm.visits.filter(v => v.day > originalDays).length };
}
