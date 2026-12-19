import "server-only";
import { marketDesk } from "../../market-actions";
import { supabaseServer } from "@/lib/supabase/server";
import { concernsAt } from "@/lib/characters/concerns";
import { briefing, type Reaction } from "@/lib/characters/briefing";
import { influenced, validInfluence, type Influence } from "@/lib/characters/influences";
import { movements, reports, unused } from "@/lib/characters/concern-evidence";
import { sharedThrough } from "@/lib/characters/world-cues";
import { roleOf } from "@/lib/characters/roles";
import { realDateOf } from "@/lib/knowledge/timeline";

function complete<T>(result: { data: T[] | null; error: unknown }) {
  if (result.error || !result.data || result.data.length >= 1000) throw Error("Incomplete briefing");
  return result.data;
}

export async function loadBriefing(project: string) {
  const desk = await marketDesk(project, true);
  const db = await supabaseServer();
  const { day } = desk;
  const [settings, first, people, history, links] = await Promise.all([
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
      .select("id,name,metadata")
      .eq("project_id", project)
      .eq("kind", "character")
      .is("archived_at", null)
      .neq("status", "archived"),
    db
      .from("character_concerns")
      .select(
        "character_id,id,root_id,day,seq,action,intensity,kind,title,fade,use_in_room,withdrawn_at,note,stake_id,settle_when",
      )
      .eq("project_id", project)
      .lte("day", day)
      .is("withdrawn_at", null),
    db
      .from("concern_influences")
      .select("id,root_id,series_id,question,deadline,direction,day,reason")
      .eq("project_id", project)
      .is("ended_day", null)
      .lte("day", day),
  ]);
  if (settings.error || first.error) throw Error("Timeline unavailable");
  const anchor = settings.data?.buffer_anchor ?? first.data?.run_date;
  const entries = complete(history);
  const influences = complete(links) as (Influence & { root_id: string })[];
  const cast = complete(people).flatMap((person) => {
    const role = roleOf(person.metadata);
    const through = anchor ? sharedThrough(anchor, day, role, role) : null;
    const open = concernsAt(
      entries.filter((e) => e.character_id === person.id),
      day,
    ).filter((c) => !c.resolved);
    return open.length ? [{ person, through, open }] : [];
  });
  const dates = [...new Set(cast.flatMap((p) => (p.through ? [p.through] : [])))].sort();
  const rows: Reaction[] = [];
  const gaps: { name: string; character: string; question: string; through: string }[] = [];
  if (dates.length) {
    const [snapshots, prices] = await Promise.all([
      db
        .from("bubble_snapshots")
        .select("character_id,run_date,items")
        .in(
          "character_id",
          cast.map((p) => p.person.id),
        )
        .gte("run_date", realDateOf(-5, dates[0]))
        .lte("run_date", dates[dates.length - 1]),
      db
        .from("ticker_points")
        .select("series_id,day,value")
        .eq("project_id", project)
        .in("day", [...new Set(dates.flatMap((d) => [realDateOf(0, d), d]))]),
    ]);
    const news = complete(snapshots);
    const points = complete(prices);
    for (const { person, through, open } of cast) {
      if (!through) continue;
      const { id: character, name } = person;
      const coverage = news.filter((n) => n.character_id === character);
      const pair = points.filter((p) => p.day === through || p.day === realDateOf(0, through));
      for (const c of open) {
        const r = c.root;
        const active = influences.filter((l) => l.root_id === r.id);
        const stake = desk.stakes.find((s) => s.character_id === character && s.id === r.stake_id);
        const direct = movements(desk, pair, through, character, r.stake_id);
        const indirect = influenced(active, desk.markets, pair, through, day, direct);
        const articles = reports(coverage, through, r.title ?? "", stake?.body);
        for (const link of active) {
          if (
            desk.markets.some((m) => validInfluence(link, m, through, day)) &&
            pair.filter((p) => p.series_id === link.series_id).length < 2
          )
            gaps.push({ name, character, through, question: link.question });
        }
        for (const signal of [...unused(c, [...direct, ...indirect]), ...unused(c, articles).slice(0, 5)]) {
          rows.push({
            character,
            name,
            through,
            root: r.id,
            title: r.title!,
            kind: r.kind!,
            test: r.settle_when!,
            intensity: c.intensity,
            signal,
          });
        }
      }
    }
  }
  return {
    day,
    anchor,
    groups: briefing(rows),
    gaps,
    people: cast.length,
    count: cast.reduce((n, p) => n + p.open.length, 0),
  };
}
