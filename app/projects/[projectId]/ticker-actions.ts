"use server";
// The Ticker desk: a board of numbers (market odds, AI and tech signals) read once a day
// with no model, and faceless posts built from one reading each. Writing a draft is one
// model call (Claude Haiku, well under a cent, from the film's AI budget) for one line of
// meaning; everything else on the post is built and checked by Studio's code. Nothing is
// published, and nothing here places, prices or recommends a bet.
import { revalidatePath } from "next/cache";
import { aiConfigured } from "@/lib/ai/configured";
import { friendlyError } from "@/lib/errors";
import { supabaseServer } from "@/lib/supabase/server";
import type { Audience } from "@/lib/posts/audience";
import { infoOf, loadConcept, loadPoints, loadSeries } from "@/lib/ticker/data";
import { buildCaption, checkTicker, readingFor, TICKER_ROLES, type Reading, type TickerSlide } from "@/lib/ticker/reading";
import { findMarkets, lookupMarket, refreshTicker } from "@/lib/ticker/refresh";
import { runTicker } from "@/lib/ticker/run";
import { loadTickerContext, type TickerPurpose } from "@/lib/ticker/context";
import { ADAPTERS, cleanRef, defaultLabel, marketAllowed, pageFor, type Adapter, type Market } from "@/lib/ticker/sources";

type R = { ok: true; id?: string; note?: string } | { ok: false; error: string };
const fail = (e: { code?: string; message?: string } | null): R => ({ ok: false, error: friendlyError(e).message });
const touch = (projectId: string) => revalidatePath(`/projects/${projectId}/ticker`);
const today = () => new Date().toISOString().slice(0, 10);

export async function saveTickerConcept(input: { projectId: string; name: string; promise: string; voice: string; follow: string }): Promise<R> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ticker_settings_save", { p_project: input.projectId, p_name: input.name, p_promise: input.promise, p_voice: input.voice, p_follow: input.follow });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: "Concept saved. New drafts will follow it." };
}

/** Open markets under a topic, for choosing from. No model; nothing is saved. */
export async function searchMarkets(input: { projectId: string; tag: string }): Promise<{ ok: true; markets: Market[] } | { ok: false; error: string }> {
  const sb = await supabaseServer();
  const { data: caps } = await sb.rpc("my_project_capabilities", { p_project: input.projectId });
  if (!(caps as { can_edit?: boolean } | null)?.can_edit) return { ok: false, error: "Your access level doesn't allow you to edit the ticker." };
  try {
    const markets = await findMarkets(input.tag);
    return markets.length ? { ok: true, markets } : { ok: false, error: "No open yes/no markets were found under that topic." };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Polymarket couldn't be reached." }; }
}

/** Put a number on the board, then read it straight away. */
export async function addTickerNumber(input: { projectId: string; adapter: Adapter; ref: string; label?: string }): Promise<R> {
  const ref = cleanRef(input.adapter, input.ref ?? "");
  if (!ref) return { ok: false, error: input.adapter === "polymarket" ? "Paste a Polymarket market link or its slug." : input.adapter === "hn" ? "Enter a word or short phrase (up to 40 characters)." : "Enter the package's exact name." };
  const a = ADAPTERS[input.adapter];
  let label = (input.label ?? "").replace(/\s+/g, " ").trim().slice(0, 240);
  let meta: Record<string, unknown> = {};
  let page = pageFor(input.adapter, ref);
  if (input.adapter === "polymarket") {
    let m: Market | null;
    try { m = await lookupMarket(ref); } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Polymarket couldn't be reached." }; }
    if (!m) return { ok: false, error: "That isn't a yes/no market Polymarket lists. Open the market on polymarket.com and paste its link." };
    if (m.closed) return { ok: false, error: "That market has closed." };
    if (!marketAllowed(m.question) || !marketAllowed(m.event)) return { ok: false, error: "The ticker doesn't follow markets about deaths, violence, crime, illness or election winners." };
    label = m.question;
    meta = { event: m.event, event_slug: m.eventSlug, volume: m.volume, ends: m.ends, question: m.question };
    page = pageFor("polymarket", ref, m.eventSlug);
  } else if (label.length < 2) label = defaultLabel(input.adapter, ref);
  const sb = await supabaseServer();
  const { data: id, error } = await sb.rpc("ticker_series_add", { p_project: input.projectId, p_kind: a.kind, p_adapter: input.adapter, p_ref: ref, p_label: label,
    p_unit: a.unit, p_source_name: a.source, p_source_url: page, p_meta: meta });
  if (error) return fail(error);
  const r = await refreshTicker({ projectId: input.projectId, seriesIds: [String(id)], budgetMs: 25_000 });
  touch(input.projectId);
  return { ok: true, id: String(id), note: r.failed ? `Added, but it couldn't be read yet: ${r.errors[0]?.error ?? "try Refresh."}` : "Added and read." };
}

export async function setTickerNumber(input: { projectId: string; id: string; action: "pause" | "resume" | "remove" }): Promise<R> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ticker_series_set", { p_project: input.projectId, p_id: input.id, p_action: input.action });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: input.action === "remove" ? "Removed from the board. Its past posts are kept." : input.action === "pause" ? "Paused." : "Resumed." };
}

/** Read every number on this film's board now (the scheduled read does this once a day). */
export async function refreshTickerBoard(input: { projectId: string }): Promise<R> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ticker_refresh_check", { p_project: input.projectId });
  if (error) return fail(error);
  const r = await refreshTicker({ projectId: input.projectId, budgetMs: 45_000 });
  touch(input.projectId);
  return { ok: true, note: `${r.read} read${r.failed ? `, ${r.failed} couldn't be read (see the board)` : ""}.` };
}

/** Draft a post about one number's latest reading. */
export async function writeTicker(input: { projectId: string; seriesId: string; audienceId?: string | null }): Promise<R> {
  if (!aiConfigured()) return { ok: false, error: "Writing posts isn't set up on this server." };
  const sb = await supabaseServer();
  const [series] = await loadSeries(sb, input.projectId, input.seriesId);
  if (!series) return { ok: false, error: "That number isn't on the board anymore." };
  const points = (await loadPoints(sb, [series.id])).get(series.id) ?? [];
  const reading = readingFor(infoOf(series), points);
  if (!reading) return { ok: false, error: "There's no reading for that number yet. Refresh the board first." };
  const concept = await loadConcept(sb, input.projectId);
  let audience: Audience | null = null;
  if (input.audienceId) {
    const { data: au } = await sb.from("post_audiences").select("id, name, profile").eq("id", input.audienceId).eq("project_id", input.projectId).is("archived_at", null).maybeSingle();
    audience = (au as Audience | null) ?? null;
  }
  const { data: runId, error } = await sb.rpc("ticker_request", { p_project: input.projectId, p_series: series.id, p_day: reading.day });
  if (error) return fail(error);
  const context = await loadTickerContext(sb, input.projectId, reading).catch(() => null);
  const r = await runTicker(String(runId), { reading, concept, audience, today: today(), context });
  touch(input.projectId);
  return r.ok ? { ok: true, id: r.postId, note: "Draft ready. Read the checks, edit the line, then approve." } : { ok: false, error: r.error };
}

/** Save edits (the four slides, then the caption); the checks are worked out again by code. */
export async function editTicker(input: { projectId: string; postId: string; texts: string[]; version: number }): Promise<R> {
  const sb = await supabaseServer();
  const { data: post } = await sb.from("ticker_posts").select("reading, notes").eq("id", input.postId).eq("project_id", input.projectId).maybeSingle();
  if (!post) return { ok: false, error: "Post not found." };
  if (input.texts.length !== TICKER_ROLES.length + 1) return { ok: false, error: "A ticker post has four slides and a caption." };
  const text = (i: number) => String(input.texts[i] ?? "").trim().slice(0, 2400);
  const slides: TickerSlide[] = TICKER_ROLES.map((role, i) => ({ role, text: text(i) }));
  const reading = post.reading as Reading;
  const checks = checkTicker(slides, reading, today());
  const caption = text(TICKER_ROLES.length) || buildCaption(reading, slides[2].text, (post.notes as { feed?: string } | null)?.feed);
  const { error } = await sb.rpc("ticker_edit", { p_project: input.projectId, p_post: input.postId, p_slides: slides, p_checks: checks, p_caption: caption, p_version: input.version });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: checks.some((c) => !c.ok && c.block) ? "Saved. Some checks still need fixing before you can approve." : "Saved. The checks pass." };
}

export async function decideTicker(input: { projectId: string; postId: string; status: "approved" | "rejected" | "draft" }): Promise<R> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ticker_decide", { p_project: input.projectId, p_post: input.postId, p_status: input.status });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: input.status === "approved" ? "Approved. Copy the text when you're ready to make the images." : input.status === "rejected" ? "Set aside." : "Back to draft." };
}

/** Link a Knowledge Base collection to the ticker, the way one is connected to a character. */
export async function linkTickerKnowledge(input: { projectId: string; collectionId: string; purpose: TickerPurpose; note?: string }): Promise<R> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("ticker_knowledge_save", { p_project: input.projectId, p_collection: input.collectionId, p_purpose: input.purpose, p_note: input.note ?? null });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, id: String(data), note: "Linked. New drafts will draw on it." };
}

export async function unlinkTickerKnowledge(input: { projectId: string; id: string }): Promise<R> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ticker_knowledge_remove", { p_project: input.projectId, p_id: input.id });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: "Unlinked." };
}

/** Keep the treatment's text (read in her browser with her own Google permission) for the ticker's writer; null text unlinks it. */
export async function linkTickerTreatment(input: { projectId: string; referenceId: string | null; title?: string; text: string | null }): Promise<R> {
  const text = input.text == null ? null : input.text.replace(/\r/g, "").replace(/\u0000/g, "").trim().slice(0, 60000);
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ticker_treatment_save", { p_project: input.projectId, p_ref: input.referenceId, p_title: input.title ?? null, p_text: text });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: text == null ? "Treatment unlinked." : `Treatment linked (${text.split(/\s+/).filter(Boolean).length.toLocaleString()} words kept). New drafts will draw on it.` };
}
