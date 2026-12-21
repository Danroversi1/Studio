import "server-only";
import { directorMarketDesk, scheduledMarketDesk } from "@/lib/ticker/market-desk";
import { supabaseServer, type supabaseService } from "@/lib/supabase/server";
import { livingCast, availableReports, encounters } from "@/lib/characters/living-cast";
import { briefing, type Reaction } from "@/lib/characters/briefing";
import { influenced, validInfluence, type Influence } from "@/lib/characters/influences";
import { movements, reports, unused } from "@/lib/characters/concern-evidence";
import { realDateOf } from "@/lib/knowledge/timeline";

function complete<T>(result: { data: T[] | null; error: unknown }) {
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

// Keep the user and worker entry points separate. The worker is handed its
// scoped project by a claimed job and never uses a director's session.
export async function loadBriefingInputs(project: string) {
  const db = await supabaseServer();
  return readInputs(db, project, await directorMarketDesk(db, project, true));
}

export async function loadScheduledBriefingInputs(db: ReturnType<typeof supabaseService>, project: string, opening: number) {
  const desk = await scheduledMarketDesk(db, project);
  if (desk.day !== opening) throw Error("Rehearsal day changed");
  return readInputs(db, project, desk);
}

async function readInputs(
  db: Awaited<ReturnType<typeof supabaseServer>>,
  project: string,
  desk: Awaited<ReturnType<typeof directorMarketDesk>>,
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
