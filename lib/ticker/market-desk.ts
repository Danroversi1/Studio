import "server-only";
import type { supabaseServer, supabaseService } from "@/lib/supabase/server";
import { pageFor, isMarketSource } from "@/lib/ticker/sources";
import { library, type Contract, type Stake, type LinkRow } from "@/lib/ticker/market-stakes";

type Db = Awaited<ReturnType<typeof supabaseServer>>;
export async function directs(db: Db, project: string) {
  const caps = await db.rpc("my_project_capabilities", { p_project: project });
  return !caps.error && caps.data?.can_approve_canonical === true;
}

export async function contracts(db: Db, project: string) {
  const films = await db.from("projects").select("id,name").neq("status", "deleted").order("name");
  if (films.error) throw Error("Films unavailable");
  const rows = await Promise.all(
    films.data.map(async (f) => {
      if (!(await directs(db, f.id))) return [];
      return filmContracts(db, project, f);
    }),
  );
  return library(rows.flat());
}

async function filmContracts(db: Db, project: string, f: { id: string; name: string }) {
  const result = await db
    .from("ticker_series")
    .select("id,adapter,ref,label,meta,paused")
    .eq("project_id", f.id)
    .eq("kind", "market")
    .eq("unit", "%")
    .is("archived_at", null)
    .order("label");
  if (result.error || !result.data || result.data.length >= 1000) throw Error("Markets unavailable");
  return result.data.flatMap((s): Contract[] => {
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
        film: f.name,
        local: project === f.id,
        paused: s.paused,
      },
    ];
  });
}

// Rehearsals use only the film's own contracts. Do not enumerate other projects
// or rely on an implicit session filter when this is the worker's client.
async function localContracts(db: Db, project: string) {
  const film = await db.from("projects").select("id,name").eq("id", project).neq("status", "deleted").maybeSingle();
  if (film.error || !film.data || film.data.id !== project) throw Error("Film unavailable");
  return library(await filmContracts(db, project, film.data));
}

export async function directorMarketDesk(db: Db, project: string, localOnly: boolean) {
  if (!(await directs(db, project))) throw Error("Director required");
  return deskInputs(db, project, localOnly ? localContracts(db, project) : contracts(db, project));
}

// Trusted worker only. Its caller obtained the project from a schedule claim.
// A service client is never accepted as an argument to a Next server action.
export async function scheduledMarketDesk(db: ReturnType<typeof supabaseService>, project: string) {
  return deskInputs(db, project, localContracts(db, project));
}

async function deskInputs(db: Db, project: string, reading: Promise<Contract[]>) {
  const [markets, clock, cast, beats, links] = await Promise.all([
    reading,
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
