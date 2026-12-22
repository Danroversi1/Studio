import "server-only";
import type { supabaseServer, supabaseService } from "@/lib/supabase/server";
import { livingCast } from "@/lib/characters/living-cast";
import type { Influence } from "@/lib/characters/influences";
import { scheduledMarketDesk } from "@/lib/rehearsal/scheduled-markets";

export function complete<T>(result: { data: T[] | null; error: unknown }) {
  if (result.error || !result.data || result.data.length >= 1000) throw Error("Incomplete briefing");
  return result.data;
}

// Page the append-only ledgers in a stable order so long films keep their full history.
export async function pages<T>(
  load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = [];
  for (;;) {
    const page = complete(await load(rows.length, rows.length + 499));
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}

export async function loadScheduledBriefingInputs(db: ReturnType<typeof supabaseService>, project: string, opening: number) {
  const desk = await scheduledMarketDesk(db, project);
  if (desk.day !== opening) throw Error("Rehearsal day changed");
  return readInputs(db, project, desk);
}

export async function readInputs(
  db: Awaited<ReturnType<typeof supabaseServer>>,
  project: string,
  desk: Awaited<ReturnType<typeof scheduledMarketDesk>>,
) {
  const { day } = desk;
  const [settings, first, people, entries, links, starts, changes, arcs] = await Promise.all([
    db.from("sim_settings").select("buffer_anchor").eq("project_id", project).maybeSingle(),
    db
      .from("bubble_snapshots")
      .select("run_date,entities!inner(project_id)")
      .eq("project_id", project)
      .eq("entities.project_id", project)
      .order("run_date")
      .limit(1)
      .maybeSingle(),
    db
      .from("entities")
      .select("id,name,metadata")
      .eq("project_id", project)
      .eq("kind", "character")
      .is("archived_at", null)
      .neq("status", "archived"),
    pages((from, to) =>
      db
        .from("character_concerns")
        .select(
          "character_id,id,root_id,day,seq,action,intensity,kind,title,fade,use_in_room,withdrawn_at,note,stake_id,settle_when",
        )
        .eq("project_id", project)
        .lte("day", day)
        .is("withdrawn_at", null)
        .order("seq")
        .range(from, to),
    ),
    db
      .from("concern_influences")
      .select("id,root_id,series_id,question,deadline,direction,day,reason")
      .eq("project_id", project)
      .is("ended_day", null)
      .lte("day", day),
    db.from("sim_char_states").select("character_id,start_stress,start_happiness").eq("project_id", project),
    pages((from, to) =>
      db
        .from("sim_state_changes")
        .select("character_id,day,d_stress,d_happiness")
        .eq("project_id", project)
        .lte("day", day)
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    pages((from, to) =>
      db
        .from("relationship_arcs")
        .select("speaker,partner,day,seq,reason,trust,respect")
        .eq("project_id", project)
        .lte("day", day)
        .order("seq")
        .range(from, to),
    ),
  ]);
  if (settings.error || first.error) throw Error("Timeline unavailable");
  const anchor = settings.data?.buffer_anchor ?? first.data?.run_date;

  const influences = complete(links) as (Influence & { root_id: string })[];
  const initial = complete(starts);
  const cast = livingCast(complete(people), entries, initial, changes, day, anchor);
  return { db, desk, day, anchor, storedAnchor: settings.data?.buffer_anchor, cast, arcs, initial, changes, influences };
}
