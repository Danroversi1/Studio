import type { supabaseServer } from "../supabase/server";
import { backdrop, worldCutoff, type Backdrop, type Observation } from "./backdrop";
import { SERIES, type Region } from "./sources";

type Db = Awaited<ReturnType<typeof supabaseServer>>;

// Called only after the page's director check and successful emotion_cast.
// Neither the open day nor the film's region choices come from the browser.
export async function readBackdrop(db: Db, project: string, day: number): Promise<Backdrop | null> {
  const [settings, first, choices] = await Promise.all([
    db.from("sim_settings").select("clock_day,buffer_anchor").eq("project_id", project).maybeSingle(),
    db
      .from("bubble_snapshots")
      .select("run_date,entities!inner(project_id)")
      .eq("entities.project_id", project)
      .order("run_date")
      .limit(1)
      .maybeSingle(),
    db.from("bubble_settings").select("society_regions").eq("project_id", project).maybeSingle(),
  ]);
  if (settings.error || first.error || choices.error || (settings.data?.clock_day ?? 0) + 1 !== day)
    throw Error("Story settings unavailable");

  const anchor = settings.data?.buffer_anchor ?? first.data?.run_date ?? null;
  const through = worldCutoff(day, anchor, new Date());
  if (!through) return null;
  const configured: string[] = choices.data?.society_regions ?? ["US", "EU"];
  const regions = (["US", "EU"] as Region[]).filter((region) => configured.includes(region));
  if (!regions.length) return backdrop(through, [], []);

  const since = String(Number(through.slice(0, 4)) - 10) + "-01-01";
  const ids = SERIES.filter((s) => regions.includes(s.region)).map((s) => s.id);
  // One version per series and survey month, including the historical
  // observations used as the denominator for each percentile.
  const { data, error } = await db.rpc("society_points_at", {
    p_series: ids,
    p_since: since,
    p_through: through,
  });
  if (error?.code === "PGRST202" || error?.code === "42883") {
    // A preview may run before the migration. Never substitute current values.
    return { ...backdrop(through, regions, []), archiveOnly: true };
  }
  if (error || !Array.isArray(data)) throw Error("Survey history unavailable");
  return backdrop(through, regions, data as Observation[]);
}
