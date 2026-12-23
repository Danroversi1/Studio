import "server-only";
import { reviewBatches, type ReportPair } from "@/lib/rehearsal/judge-batches";
import type { SavedBeats } from "@/lib/rehearsal/director-beats";
import { supabaseServer } from "@/lib/supabase/server";
import type { Seed } from "@/lib/rehearsal/types";
import { loadBriefingInputs } from "../data";
import { readSeed } from "./seed";

// Read the same approved ledger as the Daily Briefing, through the open day only.
// Only the dated outside coverage can advance during a rehearsal.
export async function loadSeed(project: string, inspect?: (pair: ReportPair) => void): Promise<Seed> {
  return readSeed(project, await loadBriefingInputs(project), { inspect });
}

// Never attach hypothetical inputs to the seed used by other features or by
// the comparison run. Only the director rehearsal page loads this collection.
async function savedBeats(project: string, day: number) {
  const db = await supabaseServer();
  const { data, error } = await db.from("rehearsal_beats").select("start_day,version,beats")
    .eq("project_id", project).lte("start_day", day).order("start_day", { ascending: false }).limit(11);
  if (error || !data) throw Error("Rehearsal events unavailable");
  const sets = data as (SavedBeats & { start_day: number })[];
  return {
    current: sets.find(s => s.start_day === day) ?? { version: 0, beats: [] },
    past: sets.filter(s => s.start_day < day && s.beats.length).slice(0, 10),
  };
}

export async function loadReview(project: string) {
  const pairs: ReportPair[] = [];
  const seed = await loadSeed(project, (pair) => pairs.push(pair));
  const saved = await savedBeats(project, seed.day).catch(() => null);
  return { seed, saved, batches: reviewBatches(project, seed.day, pairs) };
}

// The director can refer back to the exact opening they approved. Never
// substitute today's revision for an older one, or put these notes in Seed.
// A missing note must not prevent the director from reading a saved run.
export async function openingNotes(project: string, seed?: Seed) {
  if (!seed?.relationships) return [];
  const db = await supabaseServer();
  const frames = seed.relationships.frames;
  const {data, error} = await db.from("relationship_frame_versions")
    .select("kind,revision,hub_id,other_id,hubReading:facts->>hubReading,otherReading:facts->>otherReading")
    .eq("project_id", project).eq("status", "approved").in("revision", frames.map(f => f.revision));
  if (error || !data) return [];
  return frames.flatMap(f => {
    const row = data.find(r => r.kind === f.kind && r.revision === f.revision &&
      r.hub_id === f.hub && r.other_id === f.other);
    if (!row || typeof row.hubReading !== "string" || typeof row.otherReading !== "string") return [];
    return [
      { actor: f.hub, partner: f.other, text: row.hubReading },
      { actor: f.other, partner: f.hub, text: row.otherReading },
    ];
  });
}
