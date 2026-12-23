import type { Run, Seed } from "./types";

// Only public-facing codes cross the job boundary. Never retain RPC responses,
// exception messages, rule text or provider output to explain a fallback.
const scheduleIssues = {
  schedule_off: "Daily rehearsal is off",
  paused: "World simulation paused",
  inactive: "Project inactive",
  permission_missing: "No permission for this schedule",
  schedule_changed: "Schedule changed since permission was granted",
  director_ineligible: "Director approval no longer applies",
  daily_off: "No daily allowance",
  daily_exhausted: "Daily allowance used up",
  monthly_limit: "Monthly budget too low",
  unframed: "This rehearsal started without relationship frames",
  no_frames: "No matching approved relationship",
} as const;

const issues = {
  ...scheduleIssues,
  unconfigured: "Model unavailable",
  ineligible: "Encounter or character ineligible",
  timeout: "Time limit reached",
  unavailable: "Reading unavailable",
  denied: "Reservation declined",
  invalid: "No valid reply",
  receipt: "Billing could not be confirmed",
  manual: "Manual rehearsal",
  preview: "30-day preview",
  quiet: "No eligible meeting today",
  unknown: "Reason not recorded",
} as const;
export type ReadingIssue = keyof typeof issues;
export type ReadingStatus = { model: number; builtIn: number; reasons: ReadingIssue[] };
export type ReadingHistory = Record<number, ReadingIssue[]>;

function isIssue(value: unknown): value is ReadingIssue {
  return typeof value === "string" && Object.hasOwn(issues, value);
}

export function denialIssue(raw: unknown): ReadingIssue {
  // A ready schedule can still fail a particular actor's reservation.
  return isIssue(raw) && Object.hasOwn(scheduleIssues, raw) ? raw : "denied";
}

// A live check explains current eligibility. It cannot tell us what ran earlier.
export function readingReadiness(raw: unknown, setupReady: boolean, configured: boolean): string {
  if (isIssue(raw) && Object.hasOwn(scheduleIssues, raw)) return "Off · " + issues[raw];
  if (raw !== "ready") return "Status unavailable";
  if (!setupReady) return "Off · Daily setup incomplete";
  if (!configured) return "Off · " + issues.unconfigured;
  return "On · For eligible meetings";
}

// Count accepted interpretations, never attempts or charges. A whole-day total
// includes unchanged perspectives, even when Watch hides their cards.
export function dayReadings(seed: Seed, run: Run, day: number, reasons: ReadingIssue[] = []): ReadingStatus {
  const sides = run.scenes.flatMap(scene => scene.day === day ? scene.perspective?.sides ?? [] : []);
  if (!sides.length) return { model: 0, builtIn: 0, reasons: [seed.relationships?.frames.length ? "quiet" : "unframed"] };
  const model = sides.filter(side => side.proposal).length;
  const builtIn = sides.length - model;
  const known = Array.from(new Set(reasons.filter(isIssue)));
  return { model, builtIn, reasons: !builtIn ? [] : known.length ? known : ["unknown"] };
}

export function readingLabel(status?: ReadingStatus): string {
  if (!status) return "Source not recorded";
  const { model, builtIn, reasons } = status;
  const source = model ? builtIn ? "Mixed" : "On" : "Off";
  const counts = [model && model + " model", builtIn && builtIn + " built-in"].filter(Boolean).join(", ");
  return [source, counts, ...reasons.filter(isIssue).map(code => issues[code])].filter(Boolean).join(" · ");
}
