import { routeDecisions } from "./route-decisions";
import { trustRules } from "./trust-rules";
import { encounterReadings, interpretToday, type PendingReading } from "./encounter-readings";
import type { ReadingHistory, ReadingIssue } from "./reading-status";
import type { EncounterReader } from "./reading-types";
import { isDeepStrictEqual } from "node:util";
import { enact } from "./aftermath";
import { enact as enactDaily } from "./daily-aftermath";
import { playableBeats, type DirectorBeat, type SavedBeats } from "./director-beats";
import type { Actor, Run } from "./types";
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

// Freeze the cutoffs at the time each person saw the material. Advancing the
// wall clock must never make a future-dated cue appear in yesterday's replay.
function todayOnly(fresh: Seed) {
  return fresh.exposures.filter(e => e.day === fresh.day && fresh.actors.some(a => a.id === e.actor))
    .map(e => {
      const through = e.through && e.through <= fresh.today ? e.through : null;
      return {
        ...e, through,
        cues: e.cues.filter(c => through && c.date <= through &&
          (c.type === "Report" || (c.recorded && c.recorded <= through))),
        investigations: e.investigations?.filter(i => through && i.date <= through),
        surveys: e.surveys.filter(s => through && s.date <= through),
      };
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
  const seed: Seed = snapshot({
    day: prior?.day ?? slot.day, anchor: fresh.anchor, today: slot.run_date, regions: fresh.regions,
    actors: prior?.actors ?? fresh.actors,
    // Pin the full opening policy. An untagged parent predates per-concern moves.
    // This switch is pinned for the whole generation, even if a profile
    // edit makes us discard that generation's previous simulation state.
    routeLearning: routePolicy.routeLearning === true ? true : undefined,
    routeVersion: routePolicy.routeLearning === true && routePolicy.routeVersion === 2 ? 2 : undefined,
    trustRules: routePolicy.routeLearning === true && routePolicy.routeVersion === 2 &&
      routePolicy.trustRules === true ? true : undefined,
    intentPolicy: prior ? prior.intentPolicy : fresh.intentPolicy,
    relationships: prior ? prior.relationships : fresh.relationships,
    exposures: [...prior?.exposures ?? [], ...todayOnly(fresh)],
    directorBeats: [...prior?.directorBeats ?? [], ...beats],
    emotionalFeedback: true, relationshipLearning: true, interpretSilence: true,
    perspectivesUnavailable: fresh.perspectivesUnavailable, reportReach: fresh.reportReach,
  });
  const pending: PendingReading[] = [];
  const routes = seed.routeLearning === true && seed.relationships ? routeDecisions(seed) : undefined;
  const trust = routes && seed.trustRules === true ? trustRules() : undefined;
  const recordEncounter = seed.relationships && encounterReadings(slot.project, slot.day,
    prior && parent ? parent.run.scenes : [], pending, routes, trust?.inView);
  const play = seed.routeVersion === 2 ? enactDaily : enact;
  const { path: run } = play(seed, { learning: true, elapsedDays: slot.day - seed.day + 1,
    recordEncounter, playAppointment: routes && ((path, steps) => {
      routes.attend(path, steps);
      trust?.observe(steps);
    }) });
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
