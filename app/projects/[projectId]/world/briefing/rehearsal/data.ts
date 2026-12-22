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
