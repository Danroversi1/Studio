import { retests, studyDays, type RetestRequest } from "./retests";
import type { Run, Seed } from "./types";

// The policy draw must never choose the evidence. Reopening a rehearsal or
// changing a participant's preferences cannot reroll the same test.
export const retestCalendar = (seed: Seed) => JSON.stringify(["retest-calendar-v1", seed.anchor]);

// In this exercise a witnessed request for evidence about a monitoring
// report is a request for a matched test. A private intention is insufficient.
export function witnessedRequests(seed: Seed, result: Run, extension?: number, elapsedDays?: number) {
  const days = studyDays(extension, elapsedDays);
  const requests: RetestRequest[] = [];
  const cast = new Set(seed.actors.map((a) => a.id));
  for (const { actor, day, through, cue, goal } of result.steps) {
    if (
      day < seed.day ||
      day >= seed.day + days ||
      !cast.has(actor) ||
      !cue?.angle ||
      cue.type !== "Report" ||
      !cue.id.trim() ||
      goal?.tactic !== "verify" ||
      goal.concern !== cue.concern ||
      !through ||
      through > seed.today ||
      cue.date > through
    )
      continue;
    const encountered = seed.exposures.some(
      (e) =>
        e.actor === actor &&
        e.day === day &&
        e.through === through &&
        e.cues.some(
          (c) =>
            c.id === cue.id &&
            c.type === cue.type &&
            c.angle === cue.angle &&
            c.date === cue.date &&
            c.concern === cue.concern,
        ),
    );
    const witnessed = result.scenes.some((s) => {
      const other = s.left === actor ? s.right : s.right === actor ? s.left : undefined;
      return (
        s.day === day &&
        other &&
        other !== actor &&
        cast.has(other) &&
        s.readings.some((r) => r.target === actor && r.observer === other && r.observed === "verify")
      );
    });
    if (encountered && witnessed) {
      const id = JSON.stringify(["request", actor, day, cue.id]);
      requests.push({ id, actor, day, subject: cue.id });
    }
  }
  return requests;
}

export function rehearsalRetests(seed: Seed, result: Run, paired?: number, extension?: number) {
  return retests(retestCalendar(seed), seed.day, witnessedRequests(seed, result, extension), paired, extension);
}
