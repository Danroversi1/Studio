import { preferred, type Action, type Choice } from "./learning";

// Director-only trace. A departure from a preference carries no reward or
// blame of its own. Only a later witnessed consequence could teach a lesson.
export type Mistake = {
  preferred: Action;
  taken: Action;
  stress: number;
  threshold: number;
  draw: number;
  chance: number;
  why: string;
};

// Rehearsal assumptions. Start in the last 40% of the climb from rest,
// reaching 6% at the threshold and at most 10% at peak stress.
export function lapseChance(stress: number, rest: number, threshold: number) {
  if (![stress, rest, threshold].every(Number.isFinite) || stress > 100 || threshold > 100) return 0;
  if (stress >= threshold)
    return threshold === 100 ? 0.06 : 0.06 + 0.04 * ((stress - threshold) / (100 - threshold));
  if (rest >= threshold) return 0;
  const start = rest + 0.6 * (threshold - rest);
  return 0.06 * Math.max(0, (stress - start) / (threshold - start));
}

export function stressMistake(
  choice: Choice,
  seed: string,
  stress: number,
  rest: number,
  threshold: number,
): Mistake | undefined {
  if (choice.explore) return;
  const chance = lapseChance(stress, rest, threshold);
  if (!chance) return;
  // Only an already feasible, non-aversive runner-up can replace the
  // leading choice. A tie at the top is not a lapse.
  const alternatives = { ...choice.after };
  delete alternatives[choice.on];
  if (!Object.keys(alternatives).length) return;
  const taken = preferred(alternatives, choice.tieOrder);
  if (!taken || alternatives[taken]! < 0 || alternatives[taken]! >= choice.after[choice.on]!) return;

  // A separate stream for this person's opportunity. Neither another
  // person's state nor the action itself is an input to its draw.
  const key = JSON.stringify(["pressure-v1", seed, choice.actor, choice.day, choice.situation, choice.id]);
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  const draw = (h >>> 0) / 4294967296;
  if (draw >= chance) return;
  const why = `Pressure shifted this choice from ${choice.on} to ${taken}. Stress was ${stress} with a breaking point of ${threshold}. The preferences stayed the same.`;
  return { preferred: choice.on, taken, stress, threshold, draw, chance, why };
}
