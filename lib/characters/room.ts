import { tally, voiceState } from "./state";
import { isTracked } from "../sim/rules";

export const modes = ["Interview", "Diary", "Rehearsal", "What if"] as const;
export type Mode = (typeof modes)[number];
export const kinds = [
  "Expression",
  "Revelation",
  "Exception",
  "Deception",
  "Transformation",
  "Commitment",
  "Stake",
  "Audience",
] as const;
export type Kind = (typeof kinds)[number];
export type Beat = {
  id: string;
  day: number;
  kind: Kind;
  body: string;
  parent_id: string | null;
  details: { weight?: number; private?: string; need?: string; reason?: string };
};
export type Change = { day: number; d_stress: number; d_happiness: number; note: string | null; kind: string };
export type Arc = {
  today: number;
  start: string | null;
  role: string | null;
  initial: { start_stress: number; start_happiness: number } | undefined;
  changes: Change[];
  beats: Beat[];
  knowledge: { day: number; body: string }[];
};
export type Turn = {
  run: string;
  question: string;
  line: string;
  support: string[];
  invention: string;
  tension: string;
};

export function activeValues(beats: Beat[], day: number) {
  const roots = new Map<string, Beat>();
  // Loader orders by effective day and then insertion sequence.
  for (const b of beats) {
    if (b.day > day) continue;
    if (b.kind === "Commitment") roots.set(b.id, b);
    if (b.kind === "Transformation" && b.parent_id && roots.has(b.parent_id))
      roots.set(b.parent_id, { ...b, id: b.parent_id });
  }
  return [...roots.values()].sort((a, b) => (b.details.weight ?? 0) - (a.details.weight ?? 0));
}

export function roomBrief(arc: Arc, day: number, profile: Record<string, string>) {
  if (!Number.isInteger(day) || day < 1 || day > arc.today) throw Error("Invalid story day");
  const sources: string[] = [];
  // Undated profile fields describe the current character. On earlier days
  // use only delivery cues and the dated record, never current plot knowledge.
  for (const key of [
    "voice",
    "stress_voice",
    "pressure",
    ...(day === arc.today
      ? [
          "backstory",
          "desires",
          "fears",
          "beliefs",
          "relationships",
          "expertise",
          "knows",
          "misbeliefs",
          "conceals",
        ]
      : []),
  ]) {
    if (profile[key]?.trim()) sources.push(key + " — " + profile[key].slice(0, 1000));
  }
  if (isTracked(arc.role)) {
    const state = voiceState({
      ...tally(arc.initial, arc.changes, day),
      asOf: "Day " + day,
      stressVoice: profile.stress_voice,
      pressure: profile.pressure,
    });
    sources.push("Performance — " + state.mood + ", " + state.shift);
  }
  const values = activeValues(arc.beats, day);
  for (const v of values)
    sources.push(
      "Commitment (" +
        v.details.weight +
        ") — " +
        v.body +
        (v.details.private ? " / private: " + v.details.private : ""),
    );
  const dated = arc.beats
    .filter((b) => b.day <= day && !["Audience", "Commitment", "Transformation"].includes(b.kind))
    .map((b) => {
      const linked = values.find((v) => v.id === b.parent_id);
      return {
        day: b.day,
        body:
          b.kind +
          " — " +
          b.body +
          (b.kind === "Stake" ? " (desirability " + b.details.weight + ")" : "") +
          (linked ? " / linked to " + linked.body : "") +
          (b.details.reason ? " / " + b.details.reason : ""),
      };
    });
  for (const item of [...dated, ...arc.knowledge.filter((k) => k.day <= day)]
    .sort((a, b) => a.day - b.day)
    .slice(-35))
    sources.push("Day " + item.day + " · " + item.body);
  return sources.map((s) => s.slice(0, 1500));
}

/** Only director-approved entries. No rehearsal transcript, audience notes or underlying need. */
export function sceneHistory(beats: Beat[], day: number) {
  const arc: Arc = { today: day, start: null, role: null, initial: undefined, changes: [], beats, knowledge: [] };
  return roomBrief(arc, day, {}).join("\n").slice(0, 4000);
}
export function unsupportedSources(
  speaker: string,
  ids: string[],
  cast: { name: string; research: { item_id: string }[] }[],
) {
  const allowed = new Set(
    cast.find((c) => c.name.trim().toUpperCase() === speaker.trim().toUpperCase())?.research.map((r) => r.item_id),
  );
  return ids.filter((id) => !allowed.has(id));
}
export function supportFor(sources: string[], ids: number[]) {
  return [...new Set(ids)]
    .filter((i) => Number.isInteger(i) && i >= 1 && i <= sources.length)
    .slice(0, 5)
    .map((i) => sources[i - 1]);
}
