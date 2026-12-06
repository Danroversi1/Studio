// How a character is doing right now, for everything written in their voice (scene
// dialogue, impressions of the world, and later their posts). One source, so the same
// character sounds the same everywhere:
//
//   stress and happiness  = where she started them + every approved change (World & Time)
//   how they're doing     = the latest daily 0–10 score (present-day writing only)
//   voice shift           = HER words for how their voice changes with stress, when she has
//                           written them; otherwise Studio's plain default for that level
//
// She can set the feeling for one scene; that never changes the tracked state. Only tracked
// roles (protagonist, antagonist, supporting) have a state; everyone else's voice stays fixed.
// voiceState and the helpers are pure (unit-tested); loadStates reads, never writes.
import { bound, happinessLabel, isTracked, stressLabel } from "../sim/rules";

export const STRESS_LEVELS = ["very_calm", "calm", "steady", "tense", "very_stressed"] as const;
export type StressLevel = (typeof STRESS_LEVELS)[number];
export const STRESS_LEVEL_LABEL: Record<StressLevel, string> = { very_calm: "Very calm", calm: "Calm", steady: "Steady", tense: "Tense", very_stressed: "Very stressed" };
const LEVEL_VALUE: Record<StressLevel, number> = { very_calm: -80, calm: -40, steady: 0, tense: 40, very_stressed: 80 };
export const isStressLevel = (s: unknown): s is StressLevel => typeof s === "string" && (STRESS_LEVELS as readonly string[]).includes(s);

/** Same bands as the labels shown on World & Time. */
export function stressLevel(v: number): StressLevel {
  return v <= -60 ? "very_calm" : v <= -20 ? "calm" : v < 20 ? "steady" : v < 60 ? "tense" : "very_stressed";
}

/** Studio's default when she hasn't written how this character's voice changes. */
export const DEFAULT_SHIFT: Record<StressLevel, string> = {
  very_calm: "At ease: unhurried, longer and warmer sentences, room for humor and curiosity.",
  calm: "Relaxed: their usual voice, a little more open and patient.",
  steady: "Their usual voice, unchanged.",
  tense: "Tense: shorter sentences, less patience and less small talk; their habits under pressure start to show.",
  very_stressed: "Very stressed: clipped or fragmented sentences, their habits under pressure in full, little humor; they may deflect, repeat themselves or go quiet.",
};

export interface VoiceState {
  stress_level: StressLevel; stress: string; mood: string;
  /** 0–10, present-day writing only. */
  doing: number | null;
  /** "tracked" = from World & Time; "scene" = she set it for this scene. */
  source: "tracked" | "scene";
  as_of: string;
  /** How their voice changes at this level. */
  shift: string;
  /** Whether the shift is her own words. */
  shift_by: "director" | "studio";
}

export function voiceState(input: {
  stress: number; happiness: number; doing?: number | null; override?: StressLevel | null;
  stressVoice?: string | null; pressure?: string | null; asOf: string;
}): VoiceState {
  const level = input.override ?? stressLevel(bound(input.stress));
  const hers = input.stressVoice?.trim();
  const pressure = input.pressure?.trim();
  const shift = hers
    ? `${STRESS_LEVEL_LABEL[level]} right now. The director's description of how their voice changes with stress (apply what fits this level): ${hers.slice(0, 1200)}`
    : `${DEFAULT_SHIFT[level]}${pressure && (level === "tense" || level === "very_stressed") ? ` Under pressure they: ${pressure.slice(0, 600)}` : ""}`;
  return {
    stress_level: level, stress: STRESS_LEVEL_LABEL[level],
    mood: happinessLabel(bound(input.happiness)),
    doing: input.override ? null : input.doing ?? null,
    source: input.override ? "scene" : "tracked", as_of: input.asOf, shift, shift_by: hers ? "director" : "studio",
  };
}

/** What a draft records about who was feeling what ("Johnny: Tense (set for this scene)"). */
export function stateNote(name: string, s: VoiceState | null | undefined): string {
  if (!s) return `${name}: not tracked`;
  return `${name}: ${s.stress}${s.source === "scene" ? " (set for this scene)" : ""}`;
}

/** What a writing call is given (compact; no raw numbers beyond the 0–10 score). */
export function stateForPrompt(s: VoiceState | null | undefined) {
  if (!s) return null;
  return { stress: s.stress, mood: s.mood, ...(s.doing !== null ? { how_they_are_doing_0_to_10: s.doing } : {}), as_of: s.as_of, voice_shift: s.shift };
}

/** The simulation day a story date falls on (day 1 = the start date); null when unknown. */
export function simDayOf(startDate: string | null | undefined, storyDate: string | null | undefined): number | null {
  if (!startDate || !storyDate) return null;
  const a = Date.parse(`${startDate}T12:00:00Z`), b = Date.parse(`${storyDate}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86_400_000) + 1;
}

/** Stress and happiness from the start values plus the changes up to a day (all when null). */
export function tally(start: { start_stress: number; start_happiness: number } | undefined, changes: { day: number; d_stress: number; d_happiness: number }[], throughDay: number | null) {
  let s = start?.start_stress ?? 0, h = start?.start_happiness ?? 0;
  for (const c of changes) if (throughDay === null || c.day <= throughDay) { s += c.d_stress; h += c.d_happiness; }
  return { stress: bound(s), happiness: bound(h) };
}

type Db = { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** SERVER. The state of each tracked character, as of a story date (scenes) or now (null). */
export async function loadStates(db: Db, projectId: string, chars: { id: string; role: string | null; stressVoice?: string | null; pressure?: string | null; override?: StressLevel | null }[],
  opts: { storyDate?: string | null } = {}): Promise<Map<string, VoiceState>> {
  const out = new Map<string, VoiceState>();
  const tracked = chars.filter((c) => isTracked(c.role));
  if (!tracked.length) return out;
  const ids = tracked.map((c) => c.id);
  const [{ data: starts }, { data: changes }, { data: moods }, { data: settings }] = await Promise.all([
    db.from("sim_char_states").select("character_id, start_stress, start_happiness").in("character_id", ids),
    db.from("sim_state_changes").select("character_id, day, d_stress, d_happiness").in("character_id", ids),
    db.from("mood_days").select("character_id, score, override, day").in("character_id", ids).not("score", "is", null).order("day", { ascending: false }).limit(ids.length * 5),
    db.from("sim_settings").select("start_date").eq("project_id", projectId).maybeSingle(),
  ]);
  const day = opts.storyDate ? simDayOf((settings as { start_date?: string | null } | null)?.start_date, opts.storyDate) : null;
  const asOf = opts.storyDate && day !== null ? `story date ${opts.storyDate}` : opts.storyDate ? "the latest tracked state (this scene's date isn't on the simulation's calendar)" : "now";
  const latestMood = new Map<string, number>();
  for (const m of (moods ?? []) as { character_id: string; score: number; override: number | null }[]) if (!latestMood.has(m.character_id)) latestMood.set(m.character_id, Number(m.override ?? m.score));
  for (const c of tracked) {
    const t = tally(((starts ?? []) as { character_id: string; start_stress: number; start_happiness: number }[]).find((x) => x.character_id === c.id),
      ((changes ?? []) as { character_id: string; day: number; d_stress: number; d_happiness: number }[]).filter((x) => x.character_id === c.id), day);
    out.set(c.id, voiceState({ ...t, doing: opts.storyDate ? null : latestMood.get(c.id) ?? null, override: c.override ?? null, stressVoice: c.stressVoice, pressure: c.pressure, asOf }));
  }
  return out;
}
