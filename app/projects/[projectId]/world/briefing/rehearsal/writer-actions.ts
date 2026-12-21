"use server";

import { boardNumber, references, type Board, type References } from "@/lib/rehearsal/writer-packet";
import { supabaseServer } from "@/lib/supabase/server";
import { isDailyRunId } from "./daily-data";

type Result = { refs: References } | { error: string };

// The rehearsal is director-only. Resolve every entity and board here, under
// the signed-in user's RLS policies. Never accept a caller's list of IDs.
export async function loadWriterReferences(project: string, day: number, beatVersion: number, runId?: string): Promise<Result> {
  const changed = { error: runId === undefined ? "Access, the open day or director events changed. Reload the rehearsal."
    : "Couldn’t verify this saved rehearsal. Check access and reload." };
  if (typeof project !== "string" || !Number.isSafeInteger(day) || day < 1 ||
      (runId !== undefined && !isDailyRunId(runId)) ||
      !Number.isSafeInteger(beatVersion) || beatVersion < 0) return changed;
  try {
    const db = await supabaseServer();
    async function current() {
      const { data, error } = await db.rpc("my_project_capabilities", { p_project: project });
      if (error || !data?.member || !data.can_review || !data.can_approve_canonical) return false;
      if (runId !== undefined) {
        // Historical packets use the completed run's day and event version.
        // Do not require today's clock, schedule or event list to still match.
        const saved = await db.from("rehearsal_runs").select("day,beat_version")
          .eq("project_id", project).eq("id", runId).eq("status", "complete").maybeSingle();
        return !saved.error && saved.data?.day === day && saved.data.beat_version === beatVersion;
      }
      const [clock, beats] = await Promise.all([
        db.from("sim_settings").select("clock_day").eq("project_id", project).maybeSingle(),
        db.from("rehearsal_beats").select("version").eq("project_id", project).eq("start_day", day).maybeSingle(),
      ]);
      return !clock.error && (clock.data?.clock_day ?? 0) + 1 === day &&
        !beats.error && (beats.data?.version ?? 0) === beatVersion;
    }
    if (!(await current())) return changed;
    async function latest(kind: "story" | "screenplay") {
      const entity = await db.from("entities").select("id,current_version_id").eq("project_id", project)
        .eq("kind", kind).is("archived_at", null).neq("status", "archived").order("created_at").limit(1).maybeSingle();
      if (entity.error) throw entity.error;
      if (!entity.data) return null;
      const { data, error } = await db.from("versions").select("id,version_number,content")
        .eq("project_id", project).eq("entity_id", entity.data.id).order("version_number", { ascending: false })
        .limit(1).maybeSingle();
      if (error) throw error;
      return data && typeof data.content?.body === "string"
        ? { body: data.content.body, number: data.version_number, approved: entity.data.current_version_id === data.id }
        : null;
    }
    const [story, script, decisions, sequences] = await Promise.all([
      latest("story"), latest("screenplay"),
      db.from("story_notebook").select("body").eq("project_id", project).eq("kind", "decision")
        .eq("status", "confirmed").order("updated_at", { ascending: false }).limit(20),
      db.from("storyboard_sequences").select("id,title,brief").eq("project_id", project)
        .is("archived_at", null).ilike("title", "Episode %").order("created_at").limit(100),
    ]);
    if (decisions.error || sequences.error) throw Error("Reference read failed");
    const boards = ((sequences.data ?? []) as Board[]).filter((b) => boardNumber(b.title));
    const frames = boards.length ? await db.from("storyboard_shots").select("sequence_id,state,content,notes")
      .eq("project_id", project).in("sequence_id", boards.map((b) => b.id)).is("archived_at", null)
      .order("position").order("id").limit(301) : { data: [], error: null };
    if (frames.error) throw frames.error;
    if (!(await current())) return changed;
    const refs = references(story, script, decisions.data.map((n) => n.body), boards, frames.data ?? []);
    if (frames.data?.length === 301) refs.warnings.push("Large board set. Only the first 301 active shots were read.");
    return { refs };
  } catch {
    return { error: "Couldn’t load the writing references. Try again." };
  }
}
