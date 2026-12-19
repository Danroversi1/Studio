import type { Cue, Pressure, Tactic } from "./types";

// Story day is when the character encountered the source. Its calendar date
// may be earlier. Copy only the evidence, never a mutable cue or a private rule.
type Impression = Readonly<
  Pick<Cue, "id" | "subject" | "type" | "title" | "date" | "recorded" | "effect"> & {
    day: number;
    reading: string;
  }
>;

export type Recall = {
  day: number;
  title: string;
  first: string;
  now: string;
  concern: string;
  aim: string;
  original: Impression;
  previous: Impression;
  current: Impression;
  reason: string;
  action: Tactic;
  next: string;
};

// One instance per character per trial. The timeline retains each emitted
// revision. Only the first and last distinct interpretations feed the next one.
export function createMemory() {
  return {
    lastDay: 0,
    seen: new Set<string>(),
    beliefs: new Map<string, { original: Impression; previous: Impression }>(),
  };
}
export type Memory = ReturnType<typeof createMemory>;

function interpret(effect: Cue["effect"], fear: boolean) {
  if (effect === "uncertain") return "A lead to check before drawing any conclusions.";
  if (effect === "raise")
    return fear
      ? "The risk feels urgent enough to seek help."
      : "There may be an opening worth pursuing now.";
  return fear
    ? "There may be room to wait before taking precautions."
    : "It may be wiser to wait for a better opening.";
}

function reconsider(original: Impression, previous: Impression, current: Impression) {
  if (current.type === "Report")
    return "The report gives a reason to question the earlier reading. Its claims still need checking.";
  if (previous.type === "Report")
    return "The price move changes how urgent the report feels. It cannot establish whether the report was accurate.";
  if (previous.subject !== current.subject)
    return "The two contracts touch the same concern. A move in one cannot settle the other.";
  if (current.effect === "uncertain" || previous.effect === "uncertain")
    return "The reading of the market has changed. Its outcome remains open.";
  if (current.effect === original.effect && original.subject === current.subject)
    return "The latest move brings back the first impression. The intervening reversal makes it harder to trust.";
  return "The same market now points the other way. The earlier move may have been temporary.";
}

// The caller selects one eligible, material cue per story day, after the
// character's cutoff, active concerns and retrospective mode are checked.
export function remember(memory: Memory, day: number, cue: Cue, pressure: Pressure): Recall | undefined {
  if (
    !Number.isInteger(day) ||
    day <= memory.lastDay ||
    !cue.id ||
    cue.concern !== pressure.id ||
    memory.seen.has(cue.id)
  )
    return;
  memory.lastDay = day;
  memory.seen.add(cue.id);
  const belief = memory.beliefs.get(pressure.id);
  if (belief?.previous.effect === cue.effect) return;

  const fear = pressure.kind === "Fear";
  const { id, subject, type, title, date, recorded, effect } = cue;
  const current: Impression = Object.freeze({
    id,
    subject,
    type,
    title,
    date,
    recorded,
    effect,
    day,
    reading: interpret(effect, fear),
  });
  const original = belief?.original ?? current;
  memory.beliefs.set(pressure.id, { original, previous: current });
  if (!belief) return;

  const previous = belief.previous;
  const seekHelp = fear && effect === "raise";
  return {
    day: original.day,
    title: original.title,
    first: original.reading,
    now: current.reading,
    concern: pressure.id,
    aim: pressure.title,
    original,
    previous,
    current,
    reason: reconsider(original, previous, current),
    action: seekHelp ? "consult" : "verify",
    next: seekHelp
      ? "Ask someone independent to challenge the earlier reading before acting on the risk."
      : effect === "uncertain"
        ? "Check the new lead before abandoning the earlier plan."
        : fear
          ? "Check whether the risk has actually passed before dropping a precaution."
          : "Test the opportunity again before making a promise.",
  };
}
