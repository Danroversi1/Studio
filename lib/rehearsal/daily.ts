import { routeDecisions } from "./route-decisions";
import { encounterReadings, interpretToday, type PendingReading } from "./encounter-readings";
import type { ReadingHistory, ReadingIssue } from "./reading-status";
import type { EncounterReader } from "./reading-types";
import { isDeepStrictEqual } from "node:util";
import { enact } from "./aftermath";
import { enact as enactDaily } from "./daily-aftermath";
import { sharedThrough } from "../characters/world-cues";
import { playableBeats, validateBeats, type DirectorBeat, type SavedBeats } from "./director-beats";
import type { Actor, Exposure, Run } from "./types";
import type { DailySeed as Seed } from "./daily-seed";
import { morningBrief, type Morning } from "./morning";
import { lessonTrail, watchTimeline } from "./watch";

export type Slot = {
  project: string;
  generation: string;
  id: string;
  parent_id: string | null;
  run_date: string;
  opening: number;
  day: number;
  beat_version: number;
};

export type DailyResult = {
  v: 1;
  project: string;
  generation: string;
  id: string;
  day: number;
  opening: number;
  runDate: string;
  appliedHere: string[];
  seed: Seed;
  run: Run;
  readingIssues?: ReadingHistory;
  summary: { actions: string[]; carried: string[]; learned: string[]; morning?: Morning; note?: string };
};

// Supabase returns JSONB with different property ordering and no undefined fields.
const snapshot = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);

function profiles(actors: Actor[], elapsed: number) {
  return snapshot(actors.map(a => ({
    ...a,
    scored: !elapsed && a.scored,
    concerns: a.concerns.map(c => ({
      ...c, intensity: Math.max(0, c.intensity - c.fade * elapsed),
    })).sort(byId),
    views: [...a.views].sort((x, y) => x.partner.localeCompare(y.partner)),
  })).sort(byId));
}

export function restartReason(slot: Slot, fresh: Seed, parent: DailyResult, beats: DirectorBeat[]) {
  if (parent.v !== 1 || slot.project !== parent.project || slot.generation !== parent.generation ||
      parent.id !== slot.parent_id || parent.runDate >= slot.run_date ||
      slot.day !== Math.max(slot.opening, parent.day + 1) || parent.seed.day > parent.day)
    throw Error("Inconsistent rehearsal history");
  validateParent(parent);
  if (slot.opening < parent.opening || slot.day !== parent.day + 1 || parent.seed.anchor !== fresh.anchor)
    return "The story clock changed. This day starts a fresh rehearsal.";
  const before = profiles(parent.seed.actors, slot.day - parent.seed.day);
  if (!isDeepStrictEqual(before, profiles(fresh.actors, 0)))
    return "The approved cast or their starting state changed. This day starts with their current perspectives.";
  // Older baselines remain on the opening policy they actually used. If a run
  // already used frames, never replay withdrawn or superseded private choices.
  if (parent.seed.relationships && !isDeepStrictEqual(parent.seed.relationships, fresh.relationships))
    return "The approved relationships changed. This day starts without the previous readings.";
  if (slot.opening === parent.opening && parent.appliedHere.some(id =>
    !beats.some(b => b.id === id && isDeepStrictEqual(b, parent.seed.directorBeats?.find(old => old.id === id)))))
    return "An earlier director event was removed or changed. This day starts without the previous run’s effects.";
}

// ISO calendar dates only. The clock of the replay must never turn an
// edition first recorded tomorrow into evidence available yesterday.
function dated(value: string, through: string) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && value <= through &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function bounded(e: Exposure, person: Actor, seed: Seed) {
  const horizon = seed.anchor ? sharedThrough(seed.anchor, e.day, person.role, person.role) : seed.today;
  const through = e.through && dated(e.through, seed.today) && e.through <= horizon ? e.through : null;
  // Old reports have no recorded date. Keep the original dated exposure
  // without assigning them an invented archive date. Markets require both.
  const available = (item: { date: string; recorded?: string }) => !!through &&
    dated(item.date, through) && (item.recorded === undefined || dated(item.recorded, through));
  return {
    ...e, through,
    cues: e.cues.filter(c => available(c) && (c.type === "Report" || c.recorded !== undefined) &&
      (!c.earlier || (available(c.earlier) && Number.isSafeInteger(c.earlier.reached) &&
        c.earlier.reached > 0 && c.earlier.reached < e.day))),
    investigations: e.investigations?.filter(available),
    surveys: e.surveys.filter(available),
  };
}

// Never merge malformed history with a fresh day. An exposure for a future
// day could otherwise enter the replay even when the fresh reader saw nothing.
function validateParent({ seed, day, runDate, run }: DailyResult) {
  const invalid = () => { throw Error("Inconsistent rehearsal history"); };
  const cast = new Map(seed.actors.map(a => [a.id, a]));
  const within = (n: number) => Number.isSafeInteger(n) && n >= seed.day && n <= day;
  if (seed.today !== runDate || cast.size !== seed.actors.length ||
      validateBeats(seed, seed.directorBeats ?? [], day - seed.day + 1)) invalid();
  const seen = new Set<string>();
  for (const e of seed.exposures) {
    const key = JSON.stringify([e.day, e.actor]);
    const person = cast.get(e.actor);
    if (!person || !within(e.day) || seen.has(key)) return invalid();
    seen.add(key);
    const valid = bounded(e, person, seed);
    if (valid.through !== e.through || valid.cues.length !== e.cues.length ||
        valid.investigations?.length !== e.investigations?.length || valid.surveys.length !== e.surveys.length)
      invalid();
  }
  // Only prior pair perspectives can supply saved proposals. A duplicate
  // would otherwise silently overwrite the first witness in the replay map.
  for (const s of run.scenes) {
    if (!s.perspective) continue;
    const key = JSON.stringify([s.day, s.perspective.kind, s.left, s.right]);
    if (!within(s.day) || !cast.has(s.left) || !cast.has(s.right) || seen.has(key)) invalid();
    seen.add(key);
  }
  const reach = seed.reportReach;
  if (!reach) return;
  if (reach.day !== day || !within(reach.start)) invalid();
  const readers = new Set<string>();
  for (const p of reach.people) {
    if (!cast.has(p.actor) || readers.has(p.actor) || new Map(p.encountered).size !== p.encountered.length ||
        p.encountered.some(([, d]) => !within(d) || d < reach.start)) invalid();
    readers.add(p.actor);
  }
}

function todayOnly(fresh: Seed) {
  const cast = new Map(fresh.actors.map(a => [a.id, a]));
  const seen = new Set<string>();
  return fresh.exposures.flatMap(e => {
    const actor = cast.get(e.actor);
    if (!actor || e.day !== fresh.day) return [];
    if (seen.has(e.actor)) throw Error("Duplicate daily exposure");
    seen.add(e.actor);
    return [bounded(e, actor, fresh)];
  });
}

function recap(seed: Seed, run: Run, day: number, issues: ReadingIssue[], note?: string, previousDate?: string) {
  const current = watchTimeline(seed, run, run).find(d => d.day === day);
  const actions = (current?.rows ?? []).map(row =>
    row.action.startsWith(row.name + " ") ? row.action : row.name + " · " + row.action);
  return { actions, morning: morningBrief(seed, run, day, previousDate, issues), ...lessonTrail(seed, run, day), ...(note && { note }) };
}

// Replay only the elapsed prefix of this one private history. This reconstructs
// the engine's per-observer memory, promises, trust and pending deliveries.
// Never feed a summary, experimental branch, or a 30-day forecast back in.
function prepareDay(slot: Slot, fresh: Seed, saved: SavedBeats, parent: DailyResult | null) {
  if (!fresh.actors.length || fresh.day !== slot.day || fresh.today !== slot.run_date ||
      saved.version !== slot.beat_version || Boolean(slot.parent_id) !== Boolean(parent) ||
      (!parent && slot.day !== slot.opening)) throw Error("Incomplete rehearsal inputs");
  const reset = parent && restartReason(slot, fresh, parent, saved.beats);
  const prior = !reset && parent ? parent.seed : undefined;
  const beats = playableBeats(fresh, saved.beats.filter(b => b.day === slot.day));
  const appliedHere = [
    ...(prior && parent?.opening === slot.opening ? parent.appliedHere : []),
    ...beats.map(b => b.id),
  ];
  const routePolicy = parent ? parent.seed : fresh;
  const v2 = routePolicy.routeLearning === true && routePolicy.routeVersion === 2;
  const seed: Seed = snapshot({
    day: prior?.day ?? slot.day, anchor: fresh.anchor, today: slot.run_date, regions: fresh.regions,
    actors: prior?.actors ?? fresh.actors,
    // Pin the full opening policy. An untagged parent predates per-concern moves.
    // This switch is pinned for the whole generation, even if a profile
    // edit makes us discard that generation's previous simulation state.
    routeLearning: routePolicy.routeLearning === true ? true : undefined,
    routeVersion: v2 ? 2 : undefined,
    castNamesVersion: v2 && (!parent || parent.seed.castNamesVersion === 2) ? 2 : undefined,
    intentPolicy: prior ? prior.intentPolicy : fresh.intentPolicy,
    relationships: prior ? prior.relationships : fresh.relationships,
    exposures: [...prior?.exposures ?? [], ...todayOnly(fresh)],
    directorBeats: [...prior?.directorBeats ?? [], ...beats],
    emotionalFeedback: true, relationshipLearning: true, interpretSilence: true,
    perspectivesUnavailable: fresh.perspectivesUnavailable, reportReach: fresh.reportReach,
  });
  const pending: PendingReading[] = [];
  const routes = seed.routeLearning === true && seed.relationships ? routeDecisions(seed) : undefined;
  const recordEncounter = seed.relationships && encounterReadings(slot.project, slot.day,
    prior && parent ? parent.run.scenes : [], pending, routes);
  const play = seed.routeVersion === 2 ? enactDaily : enact;
  const { path: run } = play(seed, { learning: true, elapsedDays: slot.day - seed.day + 1,
    recordEncounter, playAppointment: routes?.attend });
  const skipped = saved.beats.some(b => b.day <= slot.day && !appliedHere.includes(b.id));
  const note = [reset, skipped && "Some events were added after their day or are no longer playable. Review them in the 30-day rehearsal."]
    .filter(Boolean).join(" ");
  const finish = (issues: ReadingIssue[]): DailyResult => {
    const summary = recap(seed, run, slot.day, issues, note, parent?.runDate);
    // Keep fallback codes outside the simulated history. Watch can step back
    // through this chain without applying today's settings to a previous day.
    const readingIssues = { ...(prior && parent?.readingIssues) };
    const status = summary.morning.characterReadings;
    if (status.builtIn) readingIssues[slot.day] = status.reasons;
    return {
      v: 1, project: slot.project, generation: slot.generation, id: slot.id,
      day: slot.day, opening: slot.opening, runDate: slot.run_date,
      appliedHere, seed, run, summary, ...(Object.keys(readingIssues).length && { readingIssues }),
    };
  };
  return { pending, finish };
}

// The manual path can replay saved decisions but never requests a reading.
export function rehearseDay(slot: Slot, fresh: Seed, saved: SavedBeats, parent: DailyResult | null): DailyResult {
  return prepareDay(slot, fresh, saved, parent).finish(["manual"]);
}

// The scheduled path observes today's actual meetings after the deterministic
// work. Replies affect tomorrow's choices, never the act that elicited them.
export async function rehearseWithReadings(slot: Slot, fresh: Seed, saved: SavedBeats,
  parent: DailyResult | null, reader: EncounterReader): Promise<DailyResult> {
  const { pending, finish } = prepareDay(slot, fresh, saved, parent);
  return finish(await interpretToday(pending, reader));
}
