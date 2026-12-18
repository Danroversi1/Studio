import { parseBullets } from "./rules";

// Pair only remaining rows and lines. A missing row inserts, a missing line removes.
export function pairEdits<T>(rows: T[], bullets: string[]) {
  return Array.from({ length: Math.max(rows.length, bullets.length) }, (_, i) => ({
    row: rows[i] as T | undefined,
    text: bullets[i] as string | undefined,
  }));
}

export function ruleEditPlan<T extends { id: string; version: number }>(
  rows: T[],
  baseline: { versions: string[]; initial: string[] },
  bullets: string[],
) {
  if (rows.length !== baseline.versions.length || rows.length !== baseline.initial.length ||
      rows.some((r, i) => baseline.versions[i] !== r.id + ":" + r.version)) return null;

  // A displayed sentence can stand for a disabled rule or numeric effects.
  // Reserve exact matches before pairing edits, consuming each occurrence once.
  const original = baseline.initial.map(sentence => parseBullets("- " + sentence)[0]);
  const fixed = original.map((text, i) => text !== undefined && text === bullets[i]);
  const available = new Map<string, number[]>();
  for (let i = rows.length - 1; i >= 0; i--) {
    if (fixed[i]) continue;
    const text = original[i];
    if (!available.has(text)) available.set(text, []);
    available.get(text)!.push(i);
  }
  const keep = fixed.slice();
  const changed = bullets.filter((text, i) => {
    if (fixed[i]) return false;
    const index = available.get(text)?.pop();
    if (index === undefined) return true;
    keep[index] = true;
    return false;
  });
  return pairEdits(rows.filter((_, i) => !keep[i]), changed);
}
