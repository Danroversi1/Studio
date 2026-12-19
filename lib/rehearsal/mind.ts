import type { Tactic } from "./types";

type Encounter = Readonly<{ target: string; day: number; expected: Tactic; actual: Tactic }>;

// One observer per rehearsal. A partner's plans, traits and sources never enter this record.
export type Mind = Map<string, Map<number, Encounter>>;
export const createMind = (): Mind => new Map();

const action: Record<Tactic, string> = {
  verify: "ask for evidence",
  press: "press for a decision",
  consult: "ask for help",
  pause: "hold back",
};

// Use the last three encounters within one story week. Two matching choices
// outweigh a single exception. Break a tie in favor of the latest observation.
function pattern(mind: Mind, target: string, day: number) {
  const days = mind.get(target);
  if (!days) return;
  const recent: Encounter[] = [];
  for (let d = day - 1; d >= day - 7 && recent.length < 3; d--) {
    const item = days.get(d);
    if (item) recent.push(item);
  }
  if (!recent.length) return;
  const [latest, second, third] = recent;
  const expected = third && second.actual === third.actual ? second.actual : latest.actual;
  const matches = recent.filter((item) => item.actual === expected);
  const last = latest.day;
  const basis =
    matches.length > 1
      ? `Saw this on Day ${matches[1].day} and Day ${matches[0].day}.` +
        (latest.actual !== expected ? ` Day ${last} broke the pattern.` : "")
      : recent.length === 1
        ? "One observation on Day " + last + ". A tentative guess."
        : "Mixed responses. The choice on Day " + last + " is the latest clue.";
  return { expected, basis };
}

export function predict(mind: Mind, target: string, own: Tactic, trust: number | undefined, day: number) {
  const prior = pattern(mind, target, day);
  if (prior) return prior;
  if (trust != null && trust < 50)
    return { expected: "pause" as const, basis: "No recent encounter. Low trust suggests caution." };
  return { expected: own, basis: "No recent encounter. Assumes the other person will do the same." };
}

// Only staged actions count. Neither another prediction nor another rendering
// of a scene can give an observation extra weight.
export function observe(mind: Mind, target: string, day: number, expected: Tactic, actual: Tactic) {
  const days = mind.get(target) ?? new Map<number, Encounter>();
  const seen = days.get(day) ?? { target, day, expected, actual };
  days.set(day, seen);
  mind.set(target, days);
  const nextExpected = pattern(mind, target, day + 1)!.expected;
  const update =
    nextExpected !== seen.expected
      ? "Tomorrow they’d expect the other person to " + action[nextExpected] + " instead."
      : seen.actual !== seen.expected
        ? "One surprise hasn’t shaken the earlier expectation yet."
        : "The response fits the expectation. It still leaves the motive open.";
  return { nextExpected, update };
}

export function surprise(mind: Mind, day: number) {
  // A single cue for tomorrow's plan. If two partners surprise the observer,
  // use a stable tie-break independent of the order they were processed.
  let result: Encounter | undefined;
  for (const days of mind.values()) {
    const item = days.get(day - 1);
    if (item && item.expected !== item.actual && (!result || item.target < result.target)) result = item;
  }
  return result;
}
