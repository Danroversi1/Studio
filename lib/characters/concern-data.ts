import type { supabaseServer } from "../supabase/server";
import { actingNotes, perspectivesAt } from "./perspectives";
import { perspectiveDesk } from "./perspective-data";
import { subtext, type Entry, type PerformanceEntry, type Target } from "./concerns";
type Db = Awaited<ReturnType<typeof supabaseServer>>;
export function readConcerns(db: Db, target: Target, day: number): Promise<Entry[]>;
export function readConcerns(
  db: Db,
  target: Target,
  day: number,
  forPerformance: true,
): Promise<PerformanceEntry[]>;
export async function readConcerns(
  db: Db,
  { project, character }: Target,
  day: number,
  forPerformance = false,
): Promise<PerformanceEntry[]> {
  const table = db.from("character_concerns");
  const fields = "id,root_id,seq,day,action,intensity,kind,title,fade,use_in_room,withdrawn_at";
  const query = forPerformance
    ? table.select(fields)
    : table.select(`${fields},note,event_id,event_title,event_day,stake_id,settle_when,withdrawal_reason`);
  const result = await query
    .eq("project_id", project)
    .eq("character_id", character)
    .lte("day", day)
    .order("seq");
  if (result.error || result.data.length >= 1000) throw Error("Concern history unavailable");
  return result.data;
}
export async function performanceMemory(
  db: Db,
  target: Target,
  day: number,
  today: number,
  partner?: string,
) {
  // A director may separately opt a concern or just a personal interpretation into the room.
  try {
    const [entries, desk] = await Promise.all([
      readConcerns(db, target, day, true),
      perspectiveDesk(db, target, today),
    ]);
    const names = new Map(desk?.partners.map((p) => [p.id, p.name]));
    const views = perspectivesAt(target, day, entries, desk?.rows ?? [], new Set(names.keys()));
    // A superseded opt-in cannot leak into a period exercise. Read later
    // version IDs only to withhold permission, never to supply future text.
    const superseded = new Set(
      desk?.rows.filter((r) => !r.withdrawn_at && r.day > day).map((r) => r.source_id),
    );
    const notes = actingNotes(
      views.filter((v) => !superseded.has(v.latest.source_id)),
      names,
      partner,
    );
    return {
      private_subtext: subtext(entries, day),
      ...(notes.length ? { private_impressions: notes } : {}),
    };
  } catch {
    return { private_subtext: [] };
  }
}
