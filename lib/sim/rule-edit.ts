import { parseBullets } from "./rules";

// The editor shows a sentence even when the stored rule has numeric effects.
// Preserve unchanged rows by position, including disabled and structured rules.
export function ruleEditPlan(
  rows: { id: string; version: number }[],
  baseline: { versions: string[]; initial: string[] },
  bullets: string[],
) {
  if (rows.length !== baseline.versions.length || rows.length !== baseline.initial.length ||
      rows.some((r, i) => baseline.versions[i] !== r.id + ":" + r.version)) return null;
  return baseline.initial.map((sentence, i) =>
    bullets[i] && parseBullets("- " + sentence)[0] === bullets[i] ? "keep" : "edit");
}
