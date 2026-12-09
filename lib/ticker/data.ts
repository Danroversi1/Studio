// Reads for the Ticker desk (as the signed-in user; RLS applies). No model.
import { supabaseServer } from "../supabase/server";
import type { Audience } from "../posts/audience";
import { biggestMove, readingFor, type Check, type Reading, type SeriesInfo, type TickerSlide } from "./reading";
import type { Adapter, Kind, Point, Unit } from "./sources";
import { tickerTheme, type TickerTheme } from "./look";
import type { TickerPurpose } from "./context";
import { isTreatmentRef } from "../intake";
import { parseGoogleLink } from "../google/links";

type Db = Awaited<ReturnType<typeof supabaseServer>>;

export interface TickerConcept { name: string; promise: string; voice: string; follow: string }
export interface BoardRow {
  id: string; kind: Kind; adapter: Adapter; ref: string; label: string; unit: Unit; source_name: string; source_url: string | null;
  paused: boolean; last_success_at: string | null; last_error: string | null; reading: Reading | null;
}
export interface TickerPostRow {
  id: string; series_id: string; day: string; reading: Reading; slides: TickerSlide[]; checks: Check[];
  notes: { caption?: string; why?: string[]; drew_on?: { treatment: string | null; knowledge: { title: string; collection: string; purpose: string }[] }; audience?: { id: string; name: string } | null; feed?: string }; status: "draft" | "approved" | "rejected"; version: number; model: string | null; created_at: string;
}

type SeriesRow = Omit<BoardRow, "reading"> & { meta: Record<string, unknown> | null };
export const infoOf = (s: SeriesRow): SeriesInfo => ({
  id: s.id, kind: s.kind, adapter: s.adapter, ref: s.ref, label: s.label, unit: s.unit, source_name: s.source_name, source_url: s.source_url,
  meta: { volume: typeof s.meta?.volume === "number" ? s.meta.volume : null, ends: typeof s.meta?.ends === "string" ? s.meta.ends : null, event: typeof s.meta?.event === "string" ? s.meta.event : null },
});

/** The last 45 days of readings for some series. The API returns at most 1,000 rows per request. */
export async function loadPoints(sb: Db, seriesIds: string[]): Promise<Map<string, Point[]>> {
  const by = new Map<string, Point[]>();
  if (!seriesIds.length) return by;
  const since = new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 10);
  for (let from = 0; from < 6000; from += 1000) {
    const { data, error } = await sb.from("ticker_points").select("series_id, day, value").in("series_id", seriesIds).gte("day", since).order("series_id").order("day").range(from, from + 999);
    if (error || !data?.length) break;
    for (const p of data as { series_id: string; day: string; value: number }[]) {
      if (!by.has(p.series_id)) by.set(p.series_id, []);
      by.get(p.series_id)!.push({ day: p.day, value: Number(p.value) });
    }
    if (data.length < 1000) break;
  }
  return by;
}

export async function loadSeries(sb: Db, projectId: string, id?: string): Promise<SeriesRow[]> {
  let q = sb.from("ticker_series").select("id, kind, adapter, ref, label, unit, source_name, source_url, meta, paused, last_success_at, last_error")
    .eq("project_id", projectId).is("archived_at", null).order("created_at");
  if (id) q = q.eq("id", id);
  const { data } = await q;
  return (data ?? []) as SeriesRow[];
}

export async function loadConcept(sb: Db, projectId: string): Promise<TickerConcept> {
  const { data } = await sb.from("ticker_settings").select("name, promise, voice, follow").eq("project_id", projectId).maybeSingle();
  return { name: data?.name ?? "", promise: data?.promise ?? "", voice: data?.voice ?? "", follow: data?.follow ?? "" };
}

export interface TickerSources {
  /** The treatment kept for the writer, if one was read in. */
  treatment: { ref: string | null; title: string; words: number; read_at: string | null } | null;
  /** The film's treatments that can be read in (Google Docs and Slides linked on the Treatment page). */
  treatments: { id: string; title: string; fileId: string; kind: "doc" | "slides" }[];
  links: { id: string; collection_id: string; purpose: TickerPurpose; note: string }[];
  collections: { id: string; name: string; kind: string }[];
}

/** What the ticker draws on (like a character's connections): its treatment and linked collections. */
export async function loadSources(sb: Db, projectId: string): Promise<TickerSources> {
  const [{ data: set }, { data: links }, { data: cols }, { data: story }] = await Promise.all([
    sb.from("ticker_settings").select("treatment_ref, treatment_title, treatment_text, treatment_read_at").eq("project_id", projectId).maybeSingle(),
    sb.from("ticker_knowledge").select("id, collection_id, purpose, note").eq("project_id", projectId).is("archived_at", null).order("created_at"),
    sb.from("knowledge_collections").select("id, name, kind").eq("project_id", projectId).is("archived_at", null).order("name"),
    sb.from("entities").select("id").eq("project_id", projectId).eq("kind", "story").limit(1).maybeSingle(),
  ]);
  let treatments: TickerSources["treatments"] = [];
  if (story) {
    const { data: boards } = await sb.from("research_boards").select("id").eq("project_id", projectId).eq("entity_id", story.id);
    const ids = (boards ?? []).map((b) => b.id);
    if (ids.length) {
      const { data: refs } = await sb.from("research_references").select("id, title, source_url, attribution, observations, preview_asset_id, created_at").in("board_id", ids).order("created_at", { ascending: false });
      treatments = ((refs ?? []) as { id: string; title: string | null; source_url: string; attribution: string | null; observations: string | null; preview_asset_id: string | null }[])
        .filter((r) => isTreatmentRef(r)).flatMap((r) => { const l = parseGoogleLink(r.source_url); return l && (l.kind === "doc" || l.kind === "slides") ? [{ id: r.id, title: r.title || "Treatment", fileId: l.id, kind: l.kind }] : []; });
    }
  }
  const text = typeof set?.treatment_text === "string" ? set.treatment_text : "";
  return {
    treatment: text ? { ref: (set?.treatment_ref as string | null) ?? null, title: String(set?.treatment_title ?? "Treatment"), words: text.trim().split(/\s+/).filter(Boolean).length, read_at: (set?.treatment_read_at as string | null) ?? null } : null,
    treatments, links: ((links ?? []) as { id: string; collection_id: string; purpose: TickerPurpose; note: string | null }[]).map((l) => ({ ...l, note: l.note ?? "" })),
    collections: (cols ?? []) as TickerSources["collections"],
  };
}

/** The film's look for the slide images: its default direction, else an approved one, else the first. */
export async function loadTheme(sb: Db, projectId: string): Promise<TickerTheme> {
  const { data } = await sb.from("look_directions").select("name, intention, notes, palette, status, is_default, position").eq("project_id", projectId).neq("status", "archived").order("position").limit(20);
  const rows = (data ?? []) as { name: string; intention: string | null; notes: string | null; palette: unknown; status: string; is_default: boolean }[];
  const d = rows.find((r) => r.is_default) ?? rows.find((r) => r.status === "approved") ?? rows[0];
  if (!d) return tickerTheme(null);
  const palette = (Array.isArray(d.palette) ? d.palette : []).filter((c): c is { hex: string; label?: string } => !!c && typeof (c as { hex?: unknown }).hex === "string");
  return tickerTheme({ name: d.name, intention: d.intention ?? "", notes: d.notes ?? "", palette });
}

export async function getTickerDesk(projectId: string) {
  const sb = await supabaseServer();
  const [sources, theme, concept, series, { data: posts }, { data: auds }] = await Promise.all([
    loadSources(sb, projectId),
    loadTheme(sb, projectId),
    loadConcept(sb, projectId),
    loadSeries(sb, projectId),
    sb.from("ticker_posts").select("id, series_id, day, reading, slides, checks, notes, status, version, model, created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(40),
    sb.from("post_audiences").select("id, name, profile, updated_at").eq("project_id", projectId).is("archived_at", null).order("created_at"),
  ]);
  const points = await loadPoints(sb, series.map((s) => s.id));
  const board: BoardRow[] = series.map((s) => {
    const { meta: _meta, ...row } = s;
    return { ...row, reading: readingFor(infoOf(s), points.get(s.id) ?? []) };
  });
  const top = biggestMove(board.filter((b) => !b.paused && b.reading).map((b) => b.reading!));
  return { sources, theme, concept, board, topId: top?.series.id ?? null, posts: (posts ?? []) as TickerPostRow[], audiences: (auds ?? []) as Audience[] };
}
