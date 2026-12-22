import "server-only";
import { marketDesk } from "../../market-actions";
import { complete, readInputs } from "./inputs";
import { supabaseServer } from "@/lib/supabase/server";
import { availableReports, encounters } from "@/lib/characters/living-cast";
import { briefing, type Reaction } from "@/lib/characters/briefing";
import { influenced, validInfluence } from "@/lib/characters/influences";
import { movements, reports, unused } from "@/lib/characters/concern-evidence";
import { realDateOf } from "@/lib/knowledge/timeline";

// Retain the existing director, session and market checks on the live desk.
export async function loadBriefingInputs(project: string) {
  const desk = await marketDesk(project, true);
  return readInputs(await supabaseServer(), project, desk);
}

export async function loadBriefing(project: string) {
  const { db, desk, day, anchor, cast, arcs, influences } = await loadBriefingInputs(project);
  const pairs = encounters(cast, arcs, day);
  const feeds = new Map<string, ReturnType<typeof availableReports>>();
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
          cast.map((p) => p.id),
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
    for (const person of cast) {
      const { through, open } = person;
      feeds.set(person.id, availableReports(news, person));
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
            title: c.title,
            kind: c.kind,
            test: c.test,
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
    cast: cast.map((p) => ({
      ...p,
      feed: feeds.get(p.id) ?? [],
      signals: new Set(rows.filter((r) => r.character === p.id).map((r) => r.signal.key)).size,
      missing: gaps.filter((g) => g.character === p.id).length,
    })),
    pairs,
    count: cast.reduce((n, p) => n + p.open.length, 0),
  };
}
