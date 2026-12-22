import "server-only";
import type { supabaseService } from "@/lib/supabase/server";
import { pageFor, isMarketSource } from "@/lib/ticker/sources";
import { library, type Contract, type Stake, type LinkRow } from "@/lib/ticker/market-stakes";

type Db = ReturnType<typeof supabaseService>;

// Only a schedule claim can select the project. This reader does not import
// the live market actions, fetch public contracts or enumerate other films.
async function localContracts(db: Db, project: string) {
  const film = await db.from("projects").select("id,name").eq("id", project).neq("status", "deleted").maybeSingle();
  if (film.error || !film.data || film.data.id !== project) throw Error("Film unavailable");
  const filmName = film.data.name;
  const result = await db
    .from("ticker_series")
    .select("id,adapter,ref,label,meta,paused")
    .eq("project_id", project)
    .eq("kind", "market")
    .eq("unit", "%")
    .is("archived_at", null)
    .order("label");
  if (result.error || !result.data || result.data.length >= 1000) throw Error("Markets unavailable");
  return library(result.data.flatMap((s): Contract[] => {
    if (!isMarketSource(s.adapter)) return [];
    const meta = s.meta ?? {};
    const slug = s.adapter === "kalshi" ? meta.series : meta.event_slug;
    return [
      {
        id: s.id,
        adapter: s.adapter,
        ref: s.ref,
        question: String(meta.question ?? s.label),
        deadline: String(meta.ends ?? ""),
        url: pageFor(s.adapter, s.ref, typeof slug === "string" ? slug : null),
        film: filmName,
        local: true,
        paused: s.paused,
      },
    ];
  }));
}

export async function scheduledMarketDesk(db: Db, project: string) {
  const [markets, clock, cast, beats, links] = await Promise.all([
    localContracts(db, project),
    db.from("sim_settings").select("clock_day").eq("project_id", project).maybeSingle(),
    db
      .from("entities")
      .select("id,name")
      .eq("project_id", project)
      .eq("kind", "character")
      .is("archived_at", null),
    db
      .from("character_beats")
      .select("id,character_id,day,body,details")
      .eq("project_id", project)
      .eq("kind", "Stake")
      .is("withdrawn_at", null)
      .order("seq", { ascending: false }),
    db
      .from("market_stakes")
      .select("id,series_id,stake_id,day,relation,question,deadline,ended_day")
      .eq("project_id", project)
      .is("ended_day", null),
  ]);
  if (
    clock.error ||
    cast.error ||
    beats.error ||
    links.error ||
    [cast.data, beats.data, links.data].some((x) => x.length >= 1000)
  )
    throw Error("Library unavailable");
  const day = (clock.data?.clock_day ?? 0) + 1;
  const stakes = beats.data.flatMap((s): Stake[] => {
    const person = cast.data.find((c) => c.id === s.character_id);
    if (!person || s.day > day) return [];
    return [
      {
        id: s.id,
        character_id: s.character_id,
        day: s.day,
        body: s.body,
        weight: s.details.weight,
        name: person.name,
      },
    ];
  });
  return { markets, day, stakes, links: links.data as LinkRow[] };
}
