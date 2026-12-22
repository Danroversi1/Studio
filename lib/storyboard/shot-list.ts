// One contract for the writer's packet, the local preview and the server action.
// Only the editor's fields cross the boundary. Studio supplies IDs, provenance and state.
import { cleanShot, SIZES, type ShotContent } from "./shot";

export const SHOT_LIST_INSTRUCTIONS = [
  "After the Fountain screenplay, return a separate fenced JSON block containing only one object with title (the episode title) and shots (an ordered array).",
  "Each shot must have shotNumber (unique string, e.g. D01), start and end (numeric seconds), title (short beat name) and action (visible action).",
  "Include cameraNotes (framing and lens), dialogue (Speaker — “line”, one turn per line), sound, notice (review question), characters (array of names), location and notes (continuity or direction) where useful. Use strings except for characters and times.",
  "Optional size values are " + SIZES.map(([id]) => id).join(", ") + ". Omit unused fields. No other keys.",
  "Use 9:16 framing. Cover 0 through 60 seconds exactly in order without gaps or overlaps. Allow up to one decimal place and at least 0.2 seconds per shot. Keep the shot title, camera notes and review question together under 360 characters.",
].join("\n");

export const SHOT_LIST_EXAMPLE = JSON.stringify({
  title: "Episode 04 — The visitor",
  shots: [
    { shotNumber: "D01", start: 0, end: 15, title: "A silhouette", cameraNotes: "Locked wide · 35 mm",
      action: "A shadow stops at the door.", sound: "Two knocks.", size: "wide", notice: "Who moves first?" },
    { shotNumber: "D02", start: 15, end: 60, title: "The wait", action: "She waits by the window until the light fades.",
      characters: ["Jo"], location: "Kitchen", dialogue: "Jo — “Come in.”", notes: "Keep the door out of frame." },
  ],
}, null, 2);

type Frame = { content: ShotContent; notes: string };
type Cut = { title: string; shots: Frame[] };
type Result = ({ ok: true } & Cut) | { ok: false; error: string; preview?: Cut };
type Fields = Record<string, unknown>;
const keys = ["shotNumber", "start", "end", "title", "action", "cameraNotes", "dialogue", "sound", "notice", "characters", "location", "size", "notes"];
const stamp = (time: number) => String(Math.floor(time)).padStart(2, "0") + (time % 1 ? "." + Math.round(time * 10) % 10 : "");

function object(value: unknown, allowed: string[]): Fields {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected a JSON object.");
  const extra = Object.keys(value).find((key) => !allowed.includes(key));
  if (extra !== undefined) throw new Error(`Unexpected field “${extra.slice(0, 50)}”. See the example for supported fields.`);
  return value as Fields;
}

function field(obj: Fields, key: string, limit: number, required = false): string {
  const value = obj[key];
  if (!required && value === undefined) return "";
  if (typeof value !== "string" || (required && !value.trim())) throw new Error(`Enter text for ${key}.`);
  if (value.trim().length > limit) throw new Error(`Keep ${key} to ${limit} characters.`);
  if (/\u0000|[\uD800-\uDFFF]/u.test(value)) throw new Error(`Remove the invalid character from ${key}.`);
  return value.trim();
}

function time(value: unknown): number {
  // Allow an overlong draft to be previewed. Only an exact minute can be saved.
  if (typeof value !== "number" || !(value >= 0 && value <= 600) || Math.round(value * 10) / 10 !== value)
    throw new Error("Use nonnegative seconds with at most one decimal place. Previews support up to 600 seconds.");
  return value;
}

export function previewShotList(raw: string): Result {
  if (typeof raw !== "string" || !raw.trim()) return { ok: false, error: "Paste a shot list first." };
  if (raw.length > 150_000) return { ok: false, error: "Keep the shot list under 150,000 characters." };
  const text = raw.trim();
  const fenced = text.match(/^```(?:json)?[ \t]*\r?\n([\s\S]+)\n```$/i);
  let row = 0;
  try {
    const root = object(JSON.parse(fenced?.[1] ?? text), ["title", "shots"]);
    const title = field(root, "title", 120, true);
    if (!Array.isArray(root.shots) || !root.shots.length || root.shots.length > 200)
      throw new Error("Use an array of 1 to 200 shots.");
    const shots: Frame[] = [];
    const seen = new Set<string>();
    let next = 0;
    for (const value of root.shots) {
      row++;
      const s = object(value, keys);
      const shotNumber = field(s, "shotNumber", 12, true);
      if (seen.has(shotNumber.toLowerCase())) throw new Error(`Duplicate shot number ${shotNumber}.`);
      seen.add(shotNumber.toLowerCase());
      const start = time(s.start), end = time(s.end);
      if (start !== next) throw new Error(`Start this shot at ${next} seconds to keep the cut continuous.`);
      const durationS = Math.round((end - start) * 10) / 10;
      if (durationS < 0.2) throw new Error("The end must be at least 0.2 seconds after the start.");
      next = end;
      const cameraNotes = field(s, "cameraNotes", 600);
      const question = field(s, "notice", 400);
      const heading = [field(s, "title", 120, true), `${stamp(start)}–${stamp(end)} s`, cameraNotes].filter(Boolean).join(" · ");
      const notice = question ? `${heading.replace(/\.$/, "")}. ${question}` : heading;
      if (notice.length > 400) throw new Error("Shorten the title, camera notes or review question to fit the 400-character description.");
      const size = field(s, "size", 24);
      if (size && !SIZES.some(([id]) => id === size)) throw new Error("Use a size from the packet or omit size.");
      if (s.characters !== undefined && (!Array.isArray(s.characters) || s.characters.length > 12))
        throw new Error("Use an array of up to 12 character names.");
      const characters = Array.isArray(s.characters) ? s.characters.map((name) => field({ name }, "name", 80, true)) : undefined;
      const content = cleanShot({
        shotNumber, durationS, action: field(s, "action", 1200, true), dialogue: field(s, "dialogue", 1200),
        sound: field(s, "sound", 600), location: field(s, "location", 120), characters, cameraNotes, size, notice,
      });
      shots.push({ content, notes: field(s, "notes", 4000) });
    }
    if (next !== 60) {
      const difference = Math.abs(600 - Math.round(next * 10)) / 10;
      const error = `${next} s total. ${next < 60 ? "Add" : "Trim"} ${difference} s to reach 60 s before saving.`;
      return { ok: false, error, preview: { title, shots } };
    }
    return { ok: true, title, shots };
  } catch (error) {
    if (error instanceof SyntaxError) return { ok: false, error: "Paste just the JSON shot list. Check for missing quotes, commas or brackets." };
    return { ok: false, error: (row ? `Shot ${row} · ` : "") + (error instanceof Error ? error.message : "Check the shot list.") };
  }
}

// Keep the local draft out of the server action's failure response.
export function parseShotList(raw: string) {
  const result = previewShotList(raw);
  return result.ok ? result : { ok: false as const, error: result.error };
}
