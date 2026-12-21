import type { Action, Values } from "./learning";
import { comparable, recall, type Lesson, type Situation } from "./situation-memory";

type Entry = {
  day: number;
  file: number;
  action: Action;
  delta: number;
  weight: number;
  effect: number;
  usable: boolean;
};

// Decompose a score gap, without treating any single contribution as proof
// that the choice would have changed without it. Input is the bound ledger.
export function explainRecall(
  prior: Values,
  lessons: Lesson[],
  target: Situation,
  day: number,
  winner: Action,
  other: Action,
) {
  if (winner === other || prior[winner] === undefined || prior[other] === undefined)
    throw Error("Expected two distinct available actions");
  const base = prior[winner] - prior[other];
  const scores = recall(prior, lessons, target, day);
  const gap = scores[winner]! - scores[other]!;
  const entries: Entry[] = [];
  for (const l of lessons) {
    if (
      !l.delta ||
      (l.action !== winner && l.action !== other) ||
      l.day >= day ||
      !comparable(l.context, target, true)
    )
      continue;
    if (l.role !== target.role) throw Error("Unbound receipt");
    const weight = 2 ** (-(day - l.day) / 14);
    entries.push({
      day: l.day,
      file: l.file,
      action: l.action,
      delta: l.delta,
      weight,
      effect: (l.action === winner ? 1 : -1) * l.delta * weight,
      usable: l.usable,
    });
  }
  entries.sort(
    (a, b) =>
      Math.abs(b.effect) - Math.abs(a.effect) ||
      b.day - a.day ||
      a.file - b.file ||
      (a.action === b.action ? 0 : a.action < b.action ? -1 : 1) ||
      b.delta - a.delta ||
      Number(b.usable) - Number(a.usable),
  );
  // Keep the engine's final clamp and rounding separate from the receipts.
  const residual = gap - entries.reduce((value, entry) => value + entry.effect, base);
  return { base, gap, residual, entries };
}
