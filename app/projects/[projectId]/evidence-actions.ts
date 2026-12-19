"use server";
import {
  influenced,
  validInfluence,
  historyWindow,
  type Scope,
  type Influence,
} from "@/lib/characters/influences";
import { lookupMarket, historicalReadings } from "@/lib/ticker/refresh";
import { supabaseService, supabaseServer } from "@/lib/supabase/server";
import { readConcerns } from "@/lib/characters/concern-data";
import { concernsAt, type Target } from "@/lib/characters/concerns";
import { movements, reports, unused } from "@/lib/characters/concern-evidence";
import { roleOf } from "@/lib/characters/roles";
import { sharedThrough } from "@/lib/characters/world-cues";
import { realDateOf } from "@/lib/knowledge/timeline";
import { marketDesk } from "./market-actions";

async function context({ project, character, day, root, previous }: Scope) {
  const target = { project, character };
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

  const role = roleOf(person.data.metadata);
  const through = anchor ? sharedThrough(anchor, day, role, role) : null;
  const links = await db
    .from("concern_influences")
    .select("id,series_id,question,deadline,direction,day,reason")
    .eq("project_id", project)
    .eq("root_id", root)
    .is("ended_day", null);
  if (links.error && !["PGRST205", "42P01"].includes(links.error.code)) throw Error("Influences unavailable");
  return { db, desk, c, through, links: (links.data ?? []) as Influence[], ready: !links.error };
}

export async function suggestEvidence(target: Target, day: number, root: string, previous: string) {
  const { project, character } = target;
  const { db, desk, c, through, links, ready } = await context({ project, character, day, root, previous });
  const settings = { markets: desk.markets, links, ready };
  if (!through) return { through, signals: [], settings, noCoverage: true, missing: [] as string[] };

  const stake = desk.stakes.find((s) => s.character_id === character && s.id === c.root.stake_id);
  const [news, points] = await Promise.all([
    db
      .from("bubble_snapshots")
      .select("run_date,items")
      .eq("character_id", character)
      .gte("run_date", realDateOf(-5, through))
      .lte("run_date", through),
    stake || links.length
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
  const indirect = influenced(links, desk.markets, points.data, through, day, markets);
  const missing = links
    .filter(
      (l) =>
        desk.markets.some((m) => validInfluence(l, m, through, day)) &&
        points.data.filter((p) => p.series_id === l.series_id).length < 2,
    )
    .map((l) => l.series_id);
  const articles = reports(news.data, through, c.root.title ?? "", stake?.body);
  return {
    through,
    settings,
    missing,
    noCoverage: !news.data.length,
    signals: [...unused(c, [...markets, ...indirect]), ...unused(c, articles).slice(0, 5)],
  };
}

export async function setInfluence(
  scope: Scope,
  series: string,
  previous: string | null,
  direction: "raise" | "lower" | "remove",
  reason: string,
  question: string,
  deadline: string,
) {
  const db = await supabaseServer();
  const { error } = await db.rpc("concern_influence_set", {
    p_project: scope.project,
    p_character: scope.character,
    p_day: scope.day,
    p_root: scope.root,
    p_latest: scope.previous,
    p_series: series,
    p_previous: previous,
    p_direction: direction,
    p_reason: reason,
    p_question: question,
    p_deadline: deadline,
  });
  return error ? "Couldn’t save. Check the reason and reload the latest concern and market terms." : null;
}

export async function fillInfluenceHistory(scope: Scope, id: string, expectedThrough: string) {
  const { desk, links, through } = await context(scope);
  const l = links.find((l) => l.id === id);
  const m = desk.markets.find((m) => m.id === l?.series_id);
  if (!l || !m || !through || through !== expectedThrough || !validInfluence(l, m, through, scope.day))
    throw Error("Link changed");
  const { start, end } = historyWindow(through, new Date().toISOString().slice(0, 10));
  const fresh = await lookupMarket(m.ref, m.adapter);
  if (
    !fresh ||
    fresh.slug !== m.ref ||
    fresh.source !== m.adapter ||
    fresh.question !== m.question ||
    (fresh.ends ?? "") !== m.deadline
  )
    return "Refresh the Ticker and review changed terms first.";
  const rows = (await historicalReadings(fresh, start, end)).filter(
    (p) => p.day >= start && p.day < end && Number.isFinite(p.value) && p.value >= 0 && p.value <= 100,
  );
  if (!rows.length) return "No historical prices available for this week. Gaps remain empty.";
  const { data, error } = await supabaseService()
    .from("ticker_points")
    .upsert(
      rows.map((p) => ({ ...p, series_id: m.id, project_id: scope.project })),
      { onConflict: "series_id,day", ignoreDuplicates: true },
    )
    .select("day");
  if (error) throw Error("History unavailable");
  return data.length + " missing daily readings added. Existing readings preserved.";
}
