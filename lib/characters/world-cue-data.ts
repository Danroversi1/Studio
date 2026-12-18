import type { supabaseServer } from "../supabase/server";
import { currentLink, relations, type LinkRow } from "../ticker/market-stakes";
import { realDateOf } from "../knowledge/timeline";
import { roleOf } from "./roles";
import { move, sharedThrough, type Signals, type Cue } from "./world-cues";
import type { Pair } from "./relationships";

type Db = Awaited<ReturnType<typeof supabaseServer>>;
async function director(db: Db, id: string) {
  const result = await db.rpc("my_project_capabilities", { p_project: id });
  return !result.error && result.data?.can_approve_canonical === true;
}
async function marketMoves(db: Db, film: string, through: string, ids: string[], day: number) {
  const series = await db
    .from("ticker_series")
    .select("id,label,adapter,meta")
    .eq("project_id", film)
    .eq("kind", "market")
    .eq("unit", "%")
    .eq("paused", false)
    .is("archived_at", null)
    .in("adapter", ["polymarket", "kalshi"])
    .order("id")
    .limit(100);
  if (series.error) throw Error("Markets unavailable");
  if (!series.data.length) return { items: [], notes: [] };
  const points = await db
    .from("ticker_points")
    .select("series_id,day,value")
    .eq("project_id", film)
    .in(
      "series_id",
      series.data.map((s) => s.id),
    )
    .in("day", [through, realDateOf(0, through)]);
  if (points.error) throw Error("Readings unavailable");
  const items = series.data
    .flatMap((s) => {
      const m = move(
        points.data.filter((p) => p.series_id === s.id),
        through,
      );
      return m
        ? [
            {
              id: s.id,
              title: (s.meta?.question ?? s.label) + " · " + m.label,
              source: s.adapter === "kalshi" ? "Kalshi" : "Polymarket",
              date: through,
              kind: "Market" as const,
              size: Math.abs(m.delta),
            },
          ]
        : [];
    })
    .sort((a, b) => b.size - a.size);
  const notes: NonNullable<Signals["marketNotes"]> = [];
  if (ids.length && items.length) {
    const links = await db
      .from("market_stakes")
      .select("series_id,stake_id,question,deadline,relation,day,id,ended_day")
      .eq("project_id", film)
      .in(
        "series_id",
        items.map((i) => i.id),
      )
      .lte("day", day)
      .or(`ended_day.is.null,ended_day.gt.${day}`);
    // Older databases can still browse market moves before the migration.
    if (links.error && !["42P01", "PGRST205"].includes(links.error.code)) throw Error("Links unavailable");
    if (links.data?.length) {
      const beats = await db
        .from("character_beats")
        .select("id,character_id,body,details,day")
        .eq("project_id", film)
        .eq("kind", "Stake")
        .in("character_id", ids)
        .is("withdrawn_at", null)
        .lte("day", day);
      if (beats.error) throw Error("Stakes unavailable");
      for (const link of links.data as LinkRow[]) {
        const stake = beats.data.find((b) => b.id === link.stake_id);
        const m = series.data.find((s) => s.id === link.series_id);
        if (
          !stake ||
          !m ||
          !currentLink(
            link,
            { id: m.id, paused: false, question: m.meta?.question ?? m.label, deadline: m.meta?.ends ?? "" },
            stake,
            day,
          )
        )
          continue;
        notes.push({
          series: m.id,
          character: stake.character_id,
          body: stake.body,
          weight: stake.details.weight,
          meaning: relations[link.relation],
        });
      }
    }
  }
  return { items, notes };
}
// Caller verifies project editor access, both identities, and the open day.
export async function worldCues(
  db: Db,
  pair: Pair,
  day: number,
  today: number,
  marketFilm: string | null,
): Promise<Signals> {
  const { project, speaker, partner } = pair;
  const ids = [speaker, partner];
  const [settings, first, cast, events, projects, rules] = await Promise.all([
    db.from("sim_settings").select("buffer_anchor").eq("project_id", project).maybeSingle(),
    db
      .from("bubble_snapshots")
      .select("run_date,entities!inner(project_id)")
      .eq("entities.project_id", project)
      .order("run_date")
      .limit(1)
      .maybeSingle(),
    db.from("entities").select("id,name,metadata").eq("project_id", project).in("id", ids),
    db
      .from("sim_events")
      .select("id,day,approved_version,sim_event_versions(version,data)")
      .eq("project_id", project)
      .eq("status", "approved")
      .lte("day", day)
      .order("day", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(24),
    db.from("projects").select("id,name").neq("status", "deleted").order("name"),
    day === today
      ? db
          .from("sim_rules")
          .select("character_id,when_text,tend_text")
          .eq("project_id", project)
          .eq("family", "character")
          .in("character_id", ids)
          .eq("enabled", true)
          .is("archived_at", null)
          .lte("effective_day", day)
          .order("id")
      : null,
  ]);
  if (
    settings.error ||
    first.error ||
    cast.error ||
    cast.data.length !== 2 ||
    events.error ||
    projects.error ||
    rules?.error
  )
    throw Error("World unavailable");
  const anchor =
    settings.data?.buffer_anchor ?? first.data?.run_date ?? new Date().toISOString().slice(0, 10);
  const through = sharedThrough(anchor, day, roleOf(cast.data[0].metadata), roleOf(cast.data[1].metadata));
  const films = projects.data.filter((p) => p.id === project);
  const isDirector = await director(db, project);
  if (isDirector) {
    const others = await Promise.all(
      projects.data.filter((p) => p.id !== project).map(async (p) => ((await director(db, p.id)) ? p : null)),
    );
    for (const p of others) if (p) films.push(p);
  }
  if (marketFilm && !films.some((p) => p.id === marketFilm)) throw Error("Film unavailable");
  // realDateOf counts its anchor as day 1. Include the cutoff and six prior days.
  const start = realDateOf(-5, through),
    end = realDateOf(2, through);
  const [news, markets] = await Promise.all([
    db
      .from("knowledge_items")
      .select(
        "id,title,published_at,retrieved_at,knowledge_sources!inner(title,kind,watch_character,archived_at)",
      )
      .eq("project_id", project)
      .eq("knowledge_sources.kind", "feed")
      .is("archived_at", null)
      .is("knowledge_sources.archived_at", null)
      .or(
        `and(published_at.gte.${start},published_at.lt.${end}),and(published_at.is.null,retrieved_at.gte.${start},retrieved_at.lt.${end})`,
      )
      .order("published_at", { ascending: false, nullsFirst: false })
      .limit(200),
    marketFilm
      ? marketMoves(db, marketFilm, through, isDirector && marketFilm === project ? ids : [], day)
      : { items: [], notes: [] },
  ]);
  if (news.error) throw Error("Reports unavailable");
  const items: Cue[] = [];
  const people = ids.map((id) => cast.data.find((c) => c.id === id));
  const [firstPerson, secondPerson] = people;
  if (!firstPerson?.name || !secondPerson?.name) throw Error("Pair unavailable");
  const pairCast = [firstPerson, secondPerson];
  for (const e of events.data) {
    const v = e.sim_event_versions.find((x: { version: number }) => x.version === e.approved_version);
    if (!v?.data?.title || !Array.isArray(v.data.characters)) continue;
    const involved = pairCast.filter((person) =>
      v.data.characters.some((c: { character_id: string }) => c.character_id === person.id),
    );
    if (!involved.length) continue;
    items.push({
      kind: "Event",
      id: e.id,
      date: String(e.day),
      title: v.data.title,
      source: involved.map((c) => c.name).join(" and "),
      ...(involved.length === 1 ? { revealTo: pairCast.find((c) => c.id !== involved[0].id)!.name } : {}),
    });
  }
  const seen = new Set<string>();
  for (const n of news.data) {
    const src = Array.isArray(n.knowledge_sources) ? n.knowledge_sources[0] : n.knowledge_sources;
    const date = (n.published_at ?? n.retrieved_at).slice(0, 10);
    const key = n.title?.trim().toLowerCase();
    if (
      !src ||
      (src.watch_character && !ids.includes(src.watch_character)) ||
      !key ||
      seen.has(key) ||
      date > through ||
      date < start
    )
      continue;
    const owner = pairCast.find((c) => c.id === src.watch_character);
    seen.add(key);
    items.push({
      id: n.id,
      kind: "Report",
      source: owner ? owner.name + "’s feed" : src.title,
      ...(owner ? { revealTo: pairCast.find((c) => c.id !== owner.id)!.name } : {}),
      date,
      title: n.title,
    });
  }
  return {
    through,
    items: [...items, ...markets.items],
    marketNotes: markets.notes,
    films,
    rules: rules?.data ?? [],
  };
}
