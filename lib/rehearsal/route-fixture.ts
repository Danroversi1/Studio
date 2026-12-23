// Input preparation only. This module must be usable before any control runs.
import openingPin from "../../benchmarks/learning-emergence-v1.json";
import { fingerprint, verifyOpening, type Opening } from "./emergence-opening";
import type { Seed } from "./types";

export const fixture = "learning-emergence-v2";
export type Delay = { report: number; research: number; home: number };
export const cells: Delay[] = Array.from({ length: 8 }, (_, i) =>
  ({ report: i >> 2, research: (i >> 1) & 1, home: i & 1 }));

// Shift deliveries, never publication, coverage, market data, or the recipient's
// own clock. Read from the original rows so a moved item cannot move twice.
export function delayedReports(seed: Seed): Seed {
  const rows = new Map(seed.exposures.map(e => [JSON.stringify([e.actor, e.day]), e]));
  if (rows.size !== seed.exposures.length) throw Error("Duplicate exposure");
  return { ...seed, exposures: seed.exposures.map(e => {
    const prior = rows.get(JSON.stringify([e.actor, e.day - 1]));
    const reports = prior?.cues.filter(c => c.type === "Report" && prior.through &&
      prior.through <= seed.today && c.date <= prior.through) ?? [];
    const { investigations: _, ...row } = e;
    return { ...row, cues: [...e.cues.filter(c => c.type !== "Report"), ...reports],
      ...(prior?.investigations && { investigations: prior.investigations.filter(i =>
        prior.through && prior.through <= seed.today && i.date <= prior.through) }) };
  }) };
}

export function routeInputs(opening: Opening) {
  verifyOpening(opening, openingPin.sha256);
  const { seed, objectives } = opening;
  const later = delayedReports(seed);
  return cells.map(delay => ({ delay, seed: delay.report ? later : seed, objectives }));
}
export type Input = ReturnType<typeof routeInputs>[number];

export function registration(inputs: Input[], source: string) {
  const data = { fixture, opening: openingPin.sha256, source,
    calendars: inputs.map(x => ({ ...x.delay, sha256: fingerprint(x) })) };
  return { ...data, sha256: fingerprint(data) };
}
