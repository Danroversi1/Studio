import type { Run, Seed } from "./types";

// Only public-facing codes cross the job boundary. Never retain RPC responses,
// exception messages, rule text or provider output to explain a fallback.
const scheduleIssues = {
  schedule_off: "Daily rehearsal is off",
  trial_pending: "Outside the trial’s morning window",
  trial_expired: "Seven-morning trial ended",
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

// A null response means an ordinary schedule. If the check failed or the
// version changed, withhold manual controls until the next confirmed read.
export function trialDates(raw: unknown, version: number): string | null | undefined {
  if (raw === null) return null;
  if (!raw || typeof raw !== "object" || !("version" in raw) || raw.version !== version ||
      !("first_date" in raw) || !("last_date" in raw)) return;
  const { first_date: first, last_date: last } = raw;
  if (typeof first !== "string" || typeof last !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(first) || !/^\d{4}-\d{2}-\d{2}$/.test(last)) return;
  // The dates already denote New York calendar days. Use UTC for arithmetic
  // and formatting so the host zone and daylight saving never shift them.
  const start = Date.parse(first), end = Date.parse(last);
  if (end - start !== 6 * 86_400_000 || new Date(start).toISOString().slice(0, 10) !== first ||
      new Date(end).toISOString().slice(0, 10) !== last) return;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    .formatRange(start, end);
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
