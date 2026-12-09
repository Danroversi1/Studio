// Reads for the Ticker desk (as the signed-in user; RLS applies). No model.
import { supabaseServer } from "../supabase/server";
import type { Audience } from "../posts/audience";
import { biggestMove, readingFor, type Check, type Reading, type SeriesInfo, type TickerSlide } from "./reading";
import type { Adapter, Kind, Point, Unit } from "./sources";
import { cleanSlideLook, slideLookInput, tickerTheme, type SlideLook, type TickerTheme } from "./look";
import { parseGoogleLink } from "../google/links";
import { isTreatmentRef } from "../intake";
import type { SlideInfo } from "../slide-match";

type Db = Awaited<ReturnType<typeof supabaseServer>>;

export interface TickerConcept { name: string; promise: string; voice: string; follow: string }
export interface BoardRow {
  id: string; kind: Kind; adapter: Adapter; ref: string; label: string; unit: Unit; source_name: string; source_url: string | null;
  paused: boolean; last_success_at: string | null; last_error: string | null; reading: Reading | null;
}
export interface TickerPostRow {
  id: string; series_id: string; day: string; reading: Reading; slides: TickerSlide[]; checks: Check[];
  notes: { caption?: string; why?: string[]; audience?: { id: string; name: string } | null; feed?: string; kb_tone?: number }; status: "draft" | "approved" | "rejected"; version: number; model: string | null; created_at: string;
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

/** The slide she picked as the look, and whether the writer reads the Knowledge Base for tone. */
export async function loadTickerExtras(sb: Db, projectId: string): Promise<{ look: SlideLook | null; kbVoice: boolean }> {
  const { data } = await sb.from("ticker_settings").select("look, kb_voice").eq("project_id", projectId).maybeSingle();
  return { look: cleanSlideLook(data?.look), kbVoice: !!data?.kb_voice };
}

/** The film's Google Slides treatment (the deck a look slide is picked from), if one is linked. */
export async function loadTreatmentDeck(sb: Db, projectId: string): Promise<{ fileId: string; slides: SlideInfo[] | null } | null> {
  const { data } = await sb.from("research_references").select("source_url, attribution, observations, preview_asset_id, metadata, created_at")
    .eq("project_id", projectId).like("source_url", "%/presentation/d/%").order("created_at", { ascending: false }).limit(40);
  for (const r of (data ?? []) as { source_url: string; attribution: string | null; observations: string | null; preview_asset_id: string | null; metadata: Record<string, unknown> | null }[]) {
    const link = isTreatmentRef(r) ? parseGoogleLink(r.source_url) : null;
    if (link?.kind === "slides") return { fileId: link.id, slides: Array.isArray(r.metadata?.slides) ? (r.metadata!.slides as SlideInfo[]) : null };
  }
  return null;
}

export interface KbTone { title: string; text: string }
/** Up to `limit` Knowledge Base items for tone: the ones with the most writing first, each cut short. Pure. */
export function kbTone(items: { title: string | null; content: string | null; director_note?: string | null }[], limit = 6, each = 500): KbTone[] {
  const clean = (t: string | null | undefined) => (t ?? "").replace(/\s+/g, " ").trim();
  return items.map((i) => ({ title: clean(i.title).slice(0, 160), text: [clean(i.director_note), clean(i.content)].filter(Boolean).join(" ").slice(0, each) }))
    .filter((i) => i.title || i.text)
    .map((i, at) => ({ i, at })).sort((a, b) => (b.i.text.length >= 80 ? 1 : 0) - (a.i.text.length >= 80 ? 1 : 0) || a.at - b.at)
    .slice(0, limit).map((x) => x.i);
}
export async function loadKbTone(sb: Db, projectId: string): Promise<KbTone[]> {
  const { data } = await sb.from("knowledge_items").select("title, content, director_note").eq("project_id", projectId).is("archived_at", null)
    .order("updated_at", { ascending: false }).limit(40);
  return kbTone((data ?? []) as { title: string | null; content: string | null; director_note: string | null }[]);
}

/** The film's look for the slide images: the treatment slide she picked, else its default
 *  direction, else an approved one, else the first. */
export async function loadTheme(sb: Db, projectId: string, look: SlideLook | null = null): Promise<TickerTheme> {
  if (look) return { ...tickerTheme(slideLookInput(look)), source: "slide" };
  const { data } = await sb.from("look_directions").select("name, intention, notes, palette, status, is_default, position").eq("project_id", projectId).neq("status", "archived").order("position").limit(20);
  const rows = (data ?? []) as { name: string; intention: string | null; notes: string | null; palette: unknown; status: string; is_default: boolean }[];
  const d = rows.find((r) => r.is_default) ?? rows.find((r) => r.status === "approved") ?? rows[0];
  if (!d) return tickerTheme(null);
  const palette = (Array.isArray(d.palette) ? d.palette : []).filter((c): c is { hex: string; label?: string } => !!c && typeof (c as { hex?: unknown }).hex === "string");
  return { ...tickerTheme({ name: d.name, intention: d.intention ?? "", notes: d.notes ?? "", palette }), source: "direction" };
}

export async function getTickerDesk(projectId: string) {
  const sb = await supabaseServer();
  const extras = await loadTickerExtras(sb, projectId);
  const [theme, deck, kbCount, concept, series, { data: posts }, { data: auds }] = await Promise.all([
    loadTheme(sb, projectId, extras.look),
    loadTreatmentDeck(sb, projectId),
    sb.from("knowledge_items").select("id", { count: "exact", head: true }).eq("project_id", projectId).is("archived_at", null).then((r) => r.count ?? 0),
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
  return { theme, look: extras.look, kbVoice: extras.kbVoice, kbCount, deck, concept, board, topId: top?.series.id ?? null, posts: (posts ?? []) as TickerPostRow[], audiences: (auds ?? []) as Audience[] };
}
