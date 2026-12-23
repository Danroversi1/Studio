import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { reasoningCast, type Approval, type Change } from "@/lib/characters/reasoning-cast";
import type { FrameRow } from "@/lib/rehearsal/frames";
import { complete, pages } from "../inputs";

// The same signed-in, read-only projection drives previews and one-off requests.
// There is no service key, saved rehearsal, director event or lesson in this path.
export async function loadReasoning(project: string) {
  const db = await supabaseServer();
  const [access, clock] = await Promise.all([
    db.rpc("my_project_capabilities", { p_project: project }),
    db.from("sim_settings").select("clock_day").eq("project_id", project).maybeSingle(),
  ]);
  if (access.error || !access.data?.member || access.data.can_approve_canonical !== true || clock.error)
    throw Error("Director session unavailable");
  const day = (clock.data?.clock_day ?? 0) + 1;
  const [members, approvals, starts, changes, frames, available] = await Promise.all([
    db.from("entities").select("id,project_id,name,metadata").eq("project_id", project)
      .eq("kind", "character").is("archived_at", null).neq("status", "archived"),
    db.from("approved_character_rules")
      .select("project_id,character_id,revision,day,status,rules,knows:knowledge->>knows,suspects:knowledge->>suspects")
      .eq("project_id", project),
    db.from("sim_char_states").select("project_id,character_id,start_stress").eq("project_id", project),
    pages<Change>((from, to) => db.from("sim_state_changes").select("project_id,character_id,day,d_stress")
      .eq("project_id", project).lte("day", day).order("created_at").order("id").range(from, to)),
    db.from("approved_relationship_frames")
      .select("project_id,kind,revision,hub_id,other_id,hub_revision,other_revision,policy")
      .eq("project_id", project),
    db.rpc("character_reasoning_available", { p_project: project, p_day: day }),
  ]);
  const cast = reasoningCast(project, day, complete(members), complete(approvals) as Approval[], complete(starts), changes,
    complete(frames) as FrameRow[]);
  return { project, day, cast, available: !available.error && available.data === true };
}
