import "server-only";
import { loadScheduledSeed } from "@/app/projects/[projectId]/world/briefing/rehearsal/seed";
import { supabaseService } from "@/lib/supabase/server";
import type { EncounterReader } from "./reading-types";
import { rehearseDay, rehearseWithReadings, restartReason, type DailyResult, type Slot } from "./daily";
import type { SavedBeats } from "./director-beats";

type Claim = Omit<Slot, "project" | "generation"> & { lease: string };
type Outcome = "complete" | "failed" | "skipped";

// A reader can only be supplied by the scheduler entry point. Manual
// preparation, history and Watch cannot import a provider through this worker.
type ReaderFactory = (db: ReturnType<typeof supabaseService>, slot: Slot, lease: string) => EncounterReader;
export async function prepareDaily(project: string, generation: string, reader?: ReaderFactory): Promise<Outcome> {
  // Only the database can choose the slot, the parent and the lease. This
  // scheduled entry point also admits time-limited trials. The manual path
  // cannot consume a slot in one of these trials.
  const db = supabaseService();
  const claimed = await db.rpc(reader ? "rehearsal_claim_scheduled" : "rehearsal_claim", { p_project: project, p_generation: generation });
  if (claimed.error) return "failed";
  const claim: Claim | null = claimed.data;
  if (!claim) return "skipped";
  const { lease, ...window } = claim;
  const finish = (result: DailyResult | null) => db.rpc("rehearsal_finish", {
    p_run: claim.id, p_lease: lease, p_result: result, p_error: result ? null : "Preparation failed",
  });
  try {
    const [events, prior] = await Promise.all([
      db.from("rehearsal_beats").select("version,beats").eq("project_id", project)
        .eq("start_day", claim.opening).maybeSingle(),
      claim.parent_id ? db.from("rehearsal_runs").select("result").eq("project_id", project)
        .eq("generation", generation).eq("id", claim.parent_id).eq("status", "complete").single() : null,
    ]);
    if (events.error || prior?.error) throw Error("Incomplete rehearsal history");
    const saved: SavedBeats = events.data ?? { version: 0, beats: [] };
    const slot = { ...window, project, generation };
    const parent: DailyResult | null = prior?.data?.result ?? null;
    if (Boolean(parent) !== Boolean(claim.parent_id) || saved.version !== claim.beat_version)
      throw Error("Stale rehearsal history");
    const read = (reach?: DailyResult["seed"]["reportReach"]) =>
      loadScheduledSeed(db, project, claim.opening, claim.run_date, claim.day, reach);
    let fresh = await read(parent?.seed.reportReach);
    // If a branch is invalidated, rebuild the input without the previous
    // report index as well. No inherited headline can suppress a new cue.
    if (parent?.seed.reportReach && restartReason(slot, fresh, parent, saved.beats)) fresh = await read();
    const result = reader
      ? await rehearseWithReadings(slot, fresh, saved, parent, reader(db, slot, lease))
      : rehearseDay(slot, fresh, saved, parent);
    const stored = await finish(result);
    if (stored.error) throw Error("Could not confirm rehearsal");
    return stored.data === true ? "complete" : "failed";
  } catch {
    // A stale worker can't replace a completed result. A connection failure
    // here leaves the short lease to expire so the slot can be reclaimed.
    await finish(null);
    return "failed";
  }
}
