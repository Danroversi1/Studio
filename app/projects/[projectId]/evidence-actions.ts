"use server";
import { supabaseServer } from "@/lib/supabase/server";
import { readConcerns } from "@/lib/characters/concern-data";
import { concernsAt, type Target } from "@/lib/characters/concerns";
import { movements, reports, unused } from "@/lib/characters/concern-evidence";
import { roleOf } from "@/lib/characters/roles";
import { sharedThrough } from "@/lib/characters/world-cues";
import { realDateOf } from "@/lib/knowledge/timeline";
import { marketDesk } from "./market-actions";

export async function suggestEvidence(target: Target, day: number, root: string, previous: string) {
  const { project, character } = target;
  const db = await supabaseServer();
  const desk = await marketDesk(project, true);
  if (day !== desk.day) throw Error("Day changed");
  const c = concernsAt(await readConcerns(db, target, day), day).find(
    (c) => c.root.id === root && c.last.id === previous && !c.resolved,
  );
  if (!c) throw Error("Concern changed");
  const [person, settings, first] = await Promise.all([
    db
      .from("entities")
      .select("metadata")
      .eq("project_id", project)
      .eq("id", character)
      .eq("kind", "character")
      .is("archived_at", null)
      .neq("status", "archived")
      .single(),
    db.from("sim_settings").select("buffer_anchor").eq("project_id", project).maybeSingle(),
    db
      .from("bubble_snapshots")
      .select("run_date,entities!inner(project_id)")
      .eq("entities.project_id", project)
      .order("run_date")
      .limit(1)
      .maybeSingle(),
  ]);
  if (!person.data || first.error || settings.error) throw Error("Timeline unavailable");
  const anchor = settings.data?.buffer_anchor ?? first.data?.run_date;
  if (!anchor) return { through: null, signals: [] };
  const role = roleOf(person.data.metadata);
  const through = sharedThrough(anchor, day, role, role);
  const stake = desk.stakes.find((s) => s.character_id === character && s.id === c.root.stake_id);
  const [news, points] = await Promise.all([
    db
      .from("bubble_snapshots")
      .select("run_date,items")
      .eq("character_id", character)
      .gte("run_date", realDateOf(-5, through))
      .lte("run_date", through),
    stake
      ? db
          .from("ticker_points")
          .select("series_id,day,value")
          .eq("project_id", project)
          .in("day", [realDateOf(0, through), through])
      : { data: [], error: null },
  ]);
  if (news.error || points.error || !points.data || points.data.length >= 1000)
    throw Error("Evidence unavailable");
  const markets = movements(desk, points.data, through, character, c.root.stake_id);
  const articles = reports(news.data, through, c.root.title ?? "", stake?.body);
  return { through, signals: [...unused(c, markets), ...unused(c, articles).slice(0, 5)] };
}
