// Offline only. The caller supplies one reader's confirmed calendar through
// their story day and active, approved, reader-reachable contracts. The same
// underlying event key must span launch, capability and alternate contracts.
import type { LaunchCalendar } from "./launch-calendar";

type Link = { event: string; relevance: number };
export type ConfirmedLaunch = LaunchCalendar["confirmed"][number] & Link;
export type LaunchForecast = Link & {
  source: string; // Stable contract key, independent of the underlying event.
  date: string; // The reader's dated observation, never a display label.
  deadline: string;
  probability: number; // 0..1, aligned to the rival event
  drift: number; // Signed one-day change in probability, not percentage points.
};
export type PressureInput = {
  confirmed: readonly ConfirmedLaunch[];
  forecasts: readonly LaunchForecast[];
  asOf: string; // Inclusive real-world date the reader can see.
  lastOwnRelease: string | null;
};
export type PressureOptions = {
  forecastWeight?: number; // 0..1
  halfLife?: number; // 1..365 days
  saturation?: number; // 1..100 weighted events
};
export const pressureDefaults = { forecastWeight: 0.5, halfLife: 14, saturation: 3 } as const;
export type PressureContribution = {
  event: string;
  kind: "confirmed" | "expected";
  date: string;
  value: number;
  sources: string[];
};

const iso = (s: string) =>
  typeof s === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
const days = (later: string, earlier: string) => (Date.parse(later) - Date.parse(earlier)) / 86400000;
const validKey = (s: string) => typeof s === "string" && !!s && s.trim() === s;
const range = (v: number, min = 0, max = 1) => Number.isFinite(v) && v >= min && v <= max;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const round = (v: number) => Math.round(v * 1e9) / 1e9;

export function launchPressure(input: PressureInput, options: PressureOptions = {}) {
  const { asOf, lastOwnRelease } = input;
  const { forecastWeight, halfLife, saturation } = { ...pressureDefaults, ...options };
  if (!iso(asOf) || (lastOwnRelease !== null && (!iso(lastOwnRelease) || lastOwnRelease > asOf)))
    throw Error("Invalid release window");
  if (!range(forecastWeight) || !range(halfLife, 1, 365) || !range(saturation, 1, 100))
    throw Error("Invalid pressure settings");
  const fresh = (d: string) => lastOwnRelease === null || d > lastOwnRelease;
  const decay = (d: string) => 2 ** (-days(asOf, d) / halfLife);
  const observations = new Map<string, ConfirmedLaunch>();
  const contributions: PressureContribution[] = [];

  // The first confirmed release ends anticipation, even across an own
  // release reset or if the observed product has zero relevance.
  for (const item of [...input.confirmed].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    if (
      !validKey(item.event) ||
      !iso(item.date) ||
      item.date > asOf ||
      !Number.isSafeInteger(item.day) ||
      item.day < 1
    )
      continue;
    const old = observations.get(item.event);
    if (!old || item.date < old.date) observations.set(item.event, item);
    else if (item.date === old.date && item.relevance !== old.relevance)
      throw Error("Ambiguous release relevance");
  }
  for (const [event, item] of observations) {
    if (!fresh(item.date) || !range(item.relevance) || !item.relevance) continue;
    contributions.push({
      event,
      kind: "confirmed",
      date: item.date,
      value: round(item.relevance * decay(item.date)),
      sources: [],
    });
  }

  // Use one daily snapshot per event. Do not sum repeated days, repeated
  // copies or separate instruments on the same underlying development.
  const latest = new Map<string, { date: string; contracts: Map<string, LaunchForecast> }>();
  const events = new Map<string, string>();
  for (const q of forecastWeight
    ? [...input.forecasts].sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0))
    : []) {
    if (
      !validKey(q.event) ||
      !validKey(q.source) ||
      !iso(q.date) ||
      q.date > asOf ||
      !fresh(q.date) ||
      !iso(q.deadline) ||
      q.deadline < asOf ||
      !range(q.relevance) ||
      !range(q.probability) ||
      !range(q.drift, -1, 1)
    )
      continue;
    const linked = events.get(q.source);
    if (linked && linked !== q.event) throw Error("Conflicting contract link");
    events.set(q.source, q.event);
    if (observations.has(q.event)) continue;
    let group = latest.get(q.event);
    if (!group) {
      group = { date: q.date, contracts: new Map() };
      latest.set(q.event, group);
    }
    if (q.date < group.date) continue;
    const prior = group.contracts.get(q.source);
    if (
      prior &&
      (prior.deadline !== q.deadline ||
        prior.probability !== q.probability ||
        prior.relevance !== q.relevance ||
        prior.drift !== q.drift)
    )
      throw Error("Conflicting contract reading");
    group.contracts.set(q.source, q);
  }
  for (const [event, { date, contracts }] of latest) {
    const sources = Array.from(contracts.keys()).sort();
    let sum = 0;
    for (const source of sources) {
      const q = contracts.get(source)!;
      // No drift carried across the reset boundary. A near deadline raises
      // urgency, while an older observation loses weight independently.
      const drift = lastOwnRelease !== null && days(date, lastOwnRelease) <= 1 ? 0 : q.drift;
      const proximity = 14 / (14 + days(q.deadline, asOf));
      sum += q.relevance * clamp(q.probability + 0.5 * drift) * proximity;
    }
    const value = round((forecastWeight * decay(date) * sum) / sources.length);
    if (value > 0) contributions.push({ event, kind: "expected", date, value, sources });
  }
  contributions.sort((a, b) => (a.event < b.event ? -1 : a.event > b.event ? 1 : 0));
  const total = (kind: PressureContribution["kind"]) =>
    round(contributions.reduce((s, c) => s + (c.kind === kind ? c.value : 0), 0));
  const confirmed = total("confirmed"),
    expected = total("expected");
  return { pressure: round(clamp((confirmed + expected) / saturation)), confirmed, expected, contributions };
}
