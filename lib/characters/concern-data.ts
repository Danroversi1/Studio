import type { supabaseServer } from "../supabase/server";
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
export async function performanceMemory(db: Db, target: Target, day: number) {
  // RLS hides the ledger from non-directors. Keep earlier room workflows available before migration.
  try {
    return subtext(await readConcerns(db, target, day, true), day);
  } catch {
    return [];
  }
}
