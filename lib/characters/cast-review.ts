import type { Beat } from "./dynamics";
import type { CastRole } from "./roles";

export type CastRow = {
  character: string;
  name: string;
  role: CastRole;
  stress: number;
  happiness: number;
  threshold: number;
  approved: Beat["mode"] | null;
  preview: Beat | null;
};

export const MAX_BATCH = 50;

// A character at or passing their breaking point always needs an individual tick.
// Even on a quiet day, a lingering fear can raise stress or a high can wear off.
export function disposition(row: CastRow, day: number) {
  const b = row.preview;
  if (row.approved) return "approved";
  if (!b || b.mode !== "quiet" || b.busy || b.character !== row.character || b.day !== day) return "blocked";
  if (day === 1) return "opening";
  if (!b.ds && !b.dh) return "steady";
  if (b.ds > 0 || b.dh < 0 || b.stress >= b.threshold || b.stress + b.ds >= b.threshold) return "attention";
  return "routine";
}

export function selectable(row: CastRow, day: number) {
  const state = disposition(row, day);
  return state === "routine" || state === "attention";
}

export function validBatch(day: number, previews: Beat[], note: string) {
  if (
    !Number.isInteger(day) ||
    day < 2 ||
    !Array.isArray(previews) ||
    !previews.length ||
    previews.length > MAX_BATCH ||
    typeof note !== "string" ||
    !note.trim() ||
    note.length > 400
  )
    return false;
  const seen = new Set<string>();
  for (const b of previews) {
    if (
      !b ||
      b.mode !== "quiet" ||
      b.day !== day ||
      b.busy !== false ||
      typeof b.character !== "string" ||
      !b.character ||
      seen.has(b.character) ||
      !Number.isInteger(b.ds) ||
      !Number.isInteger(b.dh) ||
      (!b.ds && !b.dh)
    )
      return false;
    seen.add(b.character);
  }
  return true;
}
