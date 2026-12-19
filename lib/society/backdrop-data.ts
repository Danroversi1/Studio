import type { supabaseServer } from "../supabase/server";
import { realDateOf } from "../knowledge/timeline";
import { backdrop, worldCutoff, type Observation } from "./backdrop";
import { SERIES, type Region } from "./sources";

type Db = Awaited<ReturnType<typeof supabaseServer>>;

// Called only after the page's director check and successful emotion_cast.
// Neither the open day nor the film's region choices come from the browser.
export async function readBackdrop(db: Db, project: string, day: number) {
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
  const points: Observation[] = [];
  for (;;) {
    const page = await db
      .from("society_points")
      .select("series,period,value,fetched_at")
      .in("series", ids)
      .gte("period", since)
      .lte("period", through)
      .lt("fetched_at", realDateOf(2, through) + "T00:00:00Z")
      .order("series")
      .order("period")
      .range(points.length, points.length + 999);
    if (page.error || !page.data) throw Error("Survey readings unavailable");
    points.push(...page.data);
    if (page.data.length < 1000) break;
  }
  return backdrop(through, regions, points);
}
