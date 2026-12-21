"use server";
import { revalidatePath } from "next/cache";
import { observatorySettings } from "@/lib/ticker/observatory-settings";
import { watch, settingsError } from "@/lib/ticker/observatory";
import { groupsFor, reading } from "@/lib/ticker/appraisal";
import { roleOf } from "@/lib/characters/roles";
import { realDateOf } from "@/lib/knowledge/timeline";
import { supabaseServer } from "@/lib/supabase/server";
import { contracts, directorMarketDesk, directs } from "@/lib/ticker/market-desk";
import { linkError, type Contract, type LinkRow, type Relation } from "@/lib/ticker/market-stakes";
import { addTickerNumber } from "./ticker-actions";

export async function openMarkets(project: string) {
  return marketDesk(project, false);
}
export async function marketDesk(project: string, localOnly: boolean) {
  return directorMarketDesk(await supabaseServer(), project, localOnly);
}

export async function followMarket(project: string, id: string) {
  const db = await supabaseServer();
  if (!(await directs(db, project))) throw Error("Director required");
  const source = (await contracts(db, project)).find((m) => m.id === id && !m.local);
  if (!source) throw Error("Reopen library");
  // Fetch the public contract afresh. No film-private metadata or posts are copied.
  return addTickerNumber({ projectId: project, adapter: source.adapter, ref: source.ref });
}

export async function linkMarket(
  project: string,
  market: Pick<Contract, "id" | "question" | "deadline">,
  stake: string,
  relation: Relation,
  day: number,
  previous: string | null,
) {
  const db = await supabaseServer();
  const result = await db.rpc("market_stake_link", {
    p_project: project,
    p_series: market.id,
    p_stake: stake,
    p_relation: relation,
    p_question: market.question,
    p_deadline: market.deadline,
    p_day: day,
    p_previous: previous,
  });
  return result.error ? linkError(result.error) : null;
}

export async function unlinkMarket(project: string, id: string, day: number) {
  const db = await supabaseServer();
  const result = await db.rpc("market_stake_unlink", { p_project: project, p_link: id, p_day: day });
  return result.error ? linkError(result.error) : null;
}

export async function marketHistory(project: string, series: string) {
  const db = await supabaseServer();
  if (!(await directs(db, project))) throw Error("Director required");
  const result = await db
    .from("market_stakes")
    .select("id,series_id,stake_id,day,relation,question,deadline,ended_day")
    .eq("project_id", project)
    .eq("series_id", series)
    .not("ended_day", "is", null)
    .order("approved_at", { ascending: false })
    .limit(50);
  if (result.error) throw Error("History unavailable");
  return result.data as LinkRow[];
}

export async function previewReactions(project: string, day: number) {
  const desk = await openMarkets(project);
  if (desk.day !== day) throw Error("Day changed");
  if (!desk.links.some((link) => link.relation === "yes" || link.relation === "no")) return [];
  const db = await supabaseServer();
  const [settings, first, cast] = await Promise.all([
    db.from("sim_settings").select("buffer_anchor").eq("project_id", project).maybeSingle(),
    db
      .from("bubble_snapshots")
      .select("run_date,entities!inner(project_id)")
      .eq("entities.project_id", project)
      .order("run_date")
      .limit(1)
      .maybeSingle(),
    db
      .from("entities")
      .select("id,metadata")
      .eq("project_id", project)
      .eq("kind", "character")
      .is("archived_at", null),
  ]);
  if (settings.error || first.error || cast.error) throw Error("Timeline unavailable");
  const anchor = settings.data?.buffer_anchor ?? first.data?.run_date;
  if (!anchor) throw Error("Missing anchor");
  const groups = groupsFor(desk, new Map(cast.data.map((c) => [c.id, roleOf(c.metadata)])), anchor);
  if (!groups.length) return [];
  const dates = new Set(groups.flatMap((g) => [g.through, realDateOf(0, g.through)]));
  const points = await db
    .from("ticker_points")
    .select("series_id,day,value")
    .eq("project_id", project)
    .in("series_id", [...new Set(groups.map((g) => g.market.id))])
    .in("day", [...dates]);
  if (points.error) throw Error("Readings unavailable");
  return groups.map((g) => ({
    ...g,
    move: reading(
      points.data.filter((p) => p.series_id === g.market.id),
      g.through,
      g.inputs,
    ),
  }));
}

// The director sees current market research independently of the film's story clock.
export async function openObservatory(project: string) {
  const settings = await observatorySettings(project);
  if (!settings) throw Error("Settings unavailable");
  if (!settings.enabled.length) return null;
  const desk = await marketDesk(project, true);
  const db = await supabaseServer();
  const today = new Date().toISOString().slice(0, 10);
  const ids = desk.markets.filter((m) => m.local && !m.paused).map((m) => m.id);
  const [clock, first, points] = await Promise.all([
    db.from("sim_settings").select("buffer_anchor").eq("project_id", project).maybeSingle(),
    db
      .from("bubble_snapshots")
      .select("run_date,entities!inner(project_id)")
      .eq("entities.project_id", project)
      .order("run_date")
      .limit(1)
      .maybeSingle(),
    ids.length
      ? db
          .from("ticker_points")
          .select("series_id,day,value")
          .eq("project_id", project)
          .in("series_id", ids)
          .gte("day", realDateOf(-7, today))
          .lte("day", today)
      : { data: [], error: null },
  ]);
  if (clock.error || first.error || points.error || points.data.length >= 1000)
    throw Error("Observatory unavailable");
  const anchor = clock.data?.buffer_anchor ?? first.data?.run_date;
  const yesterday = realDateOf(0, today);
  const through =
    points.data.some((p) => p.day === today) || !points.data.some((p) => p.day === yesterday)
      ? today
      : yesterday;
  return {
    day: desk.day,
    story: anchor ? realDateOf(desk.day, anchor) : null,
    through,
    enabled: settings.enabled,
    version: settings.version,
    rows: watch(desk, points.data, through, settings.saved),
  };
}

export async function saveObservatory(
  project: string,
  version: number,
  change: { themes: string[] } | { series: string; question: string; deadline: string; topic: string },
) {
  const db = await supabaseServer();
  if (!(await directs(db, project))) return "Director required.";
  const { error } = await db.rpc("observatory_save", {
    p_project: project,
    p_version: version,
    p_themes: "themes" in change ? change.themes : null,
    ...("series" in change
      ? {
          p_series: change.series,
          p_topic: change.topic,
          p_question: change.question,
          p_deadline: change.deadline,
        }
      : {}),
  });
  if (error) return settingsError(error);
  revalidatePath(`/projects/${project}/ticker`);
  revalidatePath(`/projects/${project}/ticker/observatory`);
  revalidatePath(`/projects/${project}/connections/relationships`);
  return null;
}
