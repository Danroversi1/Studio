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
import { infoOf, loadConcept, loadPoints, loadSeries, loadTickerExtras } from "@/lib/ticker/data";
import { loadTickerContext, seriesSubject, type TickerContext } from "@/lib/ticker/context";
import { feedWorld, type WorldFed } from "@/lib/ticker/world";
import type { SeriesInfo } from "@/lib/ticker/reading";
import { cleanSlideLook, type SlideLook } from "@/lib/ticker/look";
import { buildCaption, checkTicker, readingFor, refreshNote, TICKER_ROLES, type Reading, type SourceNote, type TickerSlide } from "@/lib/ticker/reading";
import { findKalshiMarkets, findMarkets, lookupMarket, refreshTicker } from "@/lib/ticker/refresh";
import { reviseTickerSlide, runTicker } from "@/lib/ticker/run";
import { ADAPTERS, cleanRef, defaultLabel, isMarketSource, MARKET_SOURCES, marketAllowed, pageFor, topicTag, type Adapter, type Market, type MarketSource } from "@/lib/ticker/sources";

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

/** Use one slide of the treatment as the look of the slide images (null goes back to Look & Feel). */
export async function setTickerLook(input: { projectId: string; look: SlideLook | null }): Promise<R> {
  const look = input.look ? cleanSlideLook(input.look) : null;
  if (input.look && !look) return { ok: false, error: "Studio couldn't read enough colors from that slide. Choose another slide." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ticker_look_set", { p_project: input.projectId, p_look: look });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: look ? `Slide ${look.slide} is now the look. Every slide image below is redrawn in its colors.` : "Back to the film's Look & Feel." };
}

/** Whether the one written line takes its tone from the film's Knowledge Base. */
export async function setTickerKbVoice(input: { projectId: string; on: boolean }): Promise<R> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ticker_kb_voice_set", { p_project: input.projectId, p_on: input.on });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: input.on ? "New drafts will research the news and respond to the World feed and the Knowledge Base." : "New drafts will read only the number and the voice notes." };
}

/** Add a category of the film's own to the open-markets menu, or remove it. */
export async function setTickerTopic(input: { projectId: string; label: string; on: boolean }): Promise<R> {
  const label = (input.label ?? "").replace(/\s+/g, " ").trim();
  if (input.on && !topicTag(label)) return { ok: false, error: "A category is a word or short phrase: 2 to 30 letters, numbers and spaces." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ticker_topic_set", { p_project: input.projectId, p_label: label, p_on: input.on });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: input.on ? `“${label}” is in the topic menu. Press “Find open markets” to see what Polymarket and Kalshi have for it.` : `“${label}” removed from the topic menu.` };
}

const SOURCE_NAME: Record<MarketSource, string> = { polymarket: "Polymarket", kalshi: "Kalshi" };

/**
 * Open markets under a topic, for choosing from, from Polymarket, Kalshi or both. No model;
 * nothing is saved. With both, the two lists alternate, and one source failing still shows the other.
 */
export async function searchMarkets(input: { projectId: string; tag: string; sources?: MarketSource[] }): Promise<{ ok: true; markets: Market[]; note?: string } | { ok: false; error: string }> {
  const sb = await supabaseServer();
  const { data: caps } = await sb.rpc("my_project_capabilities", { p_project: input.projectId });
  if (!(caps as { can_edit?: boolean } | null)?.can_edit) return { ok: false, error: "Your access level doesn't allow you to edit the ticker." };
  const sources = MARKET_SOURCES.filter((x) => (input.sources?.length ? input.sources : MARKET_SOURCES).includes(x));
  const answers = await Promise.allSettled(sources.map((x) => (x === "kalshi" ? findKalshiMarkets(input.tag) : findMarkets(input.tag))));
  const lists = answers.map((a) => (a.status === "fulfilled" ? a.value : []));
  const markets: Market[] = [];
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i]) markets.push(l[i]);
  const why = (e: unknown, name: string) => (e instanceof Error ? e.message : `${name} couldn't be reached.`);
  const failed = answers.flatMap((a, i) => (a.status === "rejected" ? [`${SOURCE_NAME[sources[i]]}: ${why(a.reason, SOURCE_NAME[sources[i]])}`] : []));
  const empty = answers.flatMap((a, i) => (a.status === "fulfilled" && !a.value.length ? [SOURCE_NAME[sources[i]]] : []));
  if (!markets.length) return { ok: false, error: failed.length ? `Couldn't search. ${failed.join(" ")}` : "No open yes/no markets were found under that topic." };
  const note = [failed.length ? `Couldn't search ${failed.join(" ")}` : "", empty.length && sources.length > 1 ? `${empty.join(" and ")} had nothing open under this topic.` : ""].filter(Boolean).join(" ");
  return { ok: true, markets, ...(note ? { note } : {}) };
}

/** Put a number on the board, then read it straight away. */
export async function addTickerNumber(input: { projectId: string; adapter: Adapter; ref: string; label?: string }): Promise<R> {
  let ref = cleanRef(input.adapter, input.ref ?? "");
  if (!ref) return { ok: false, error: input.adapter === "polymarket" ? "Paste a Polymarket market link or its slug." : input.adapter === "kalshi" ? "Paste a Kalshi market link or its ticker." : input.adapter === "hn" ? "Enter a word or short phrase (up to 40 characters)." : "Enter the package's exact name." };
  const a = ADAPTERS[input.adapter];
  let label = (input.label ?? "").replace(/\s+/g, " ").trim().slice(0, 240);
  let meta: Record<string, unknown> = {};
  let page = pageFor(input.adapter, ref);
  if (isMarketSource(input.adapter)) {
    const name = SOURCE_NAME[input.adapter];
    let m: Market | null;
    try { m = await lookupMarket(ref, input.adapter); } catch (e) { return { ok: false, error: e instanceof Error ? e.message : `${name} couldn't be reached.` }; }
    if (!m) return { ok: false, error: input.adapter === "kalshi"
      ? "That isn't a single yes/no market Kalshi lists. A link to an event with several outcomes can't say which one: find it with “Find open markets” instead."
      : "That isn't a yes/no market Polymarket lists. Open the market on polymarket.com and paste its link." };
    if (m.closed) return { ok: false, error: "That market has closed." };
    if (!marketAllowed(m.question) || !marketAllowed(m.event)) return { ok: false, error: "The ticker doesn't follow markets about deaths, violence, crime, illness or election winners." };
    ref = m.slug;   // a Kalshi link names the event; the board keeps the market's own ticker
    label = m.question;
    meta = m.source === "kalshi"
      ? { event: m.event, event_slug: m.eventSlug, series: m.token, contracts: m.contracts ?? null, ends: m.ends, question: m.question }
      : { event: m.event, event_slug: m.eventSlug, volume: m.volume, ends: m.ends, question: m.question };
    page = pageFor(input.adapter, m.slug, m.source === "kalshi" ? m.token : m.eventSlug);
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
  // The latest value of each number before and after, to say how many actually changed.
  const latest = async () => {
    const ids = (await loadSeries(sb, input.projectId)).map((x) => x.id);
    const pts = await loadPoints(sb, ids);
    return new Map(ids.map((id) => { const p = pts.get(id)?.at(-1); return [id, p ? `${p.day}:${p.value}` : ""]; }));
  };
  const before = await latest();
  const r = await refreshTicker({ projectId: input.projectId, budgetMs: 45_000 });
  const after = await latest();
  const changed = [...after].filter(([id, v]) => v && v !== (before.get(id) ?? "")).length;
  touch(input.projectId);
  return { ok: true, note: refreshNote(r.read, r.failed, Math.min(changed, r.read)) };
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
  const { context, fed } = await worldContext(sb, input.projectId, infoOf(series));
  const { data: runId, error } = await sb.rpc("ticker_request", { p_project: input.projectId, p_series: series.id, p_day: reading.day });
  if (error) return fail(error);
  const r = await runTicker(String(runId), { reading, concept, audience, today: today(), context });
  touch(input.projectId);
  return r.ok ? { ok: true, id: r.postId, note: `Draft ready. Read the checks, edit the copy, then approve.${fedNote(fed)}` } : { ok: false, error: r.error };
}

/** The Ticker feeds the World: follow and read the number's subject there, then gather what the writer reads from it. */
async function worldContext(sb: Awaited<ReturnType<typeof supabaseServer>>, projectId: string, info: SeriesInfo): Promise<{ context?: TickerContext; fed: WorldFed | null }> {
  if (!(await loadTickerExtras(sb, projectId)).kbVoice) return { fed: null };
  const fed = await feedWorld(sb, projectId, seriesSubject(info));
  const context = await loadTickerContext(sb, projectId, info, today(), { search: !fed || !!fed.note });
  revalidatePath(`/projects/${projectId}/world`); revalidatePath(`/projects/${projectId}/knowledge`);
  return { context, fed };
}
const fedNote = (fed: WorldFed | null) => (!fed ? "" : fed.note ? ` ${fed.note}` : ` The World ${fed.started ? "now follows" : "read"} “${fed.topic}”${fed.added ? ` (${fed.added} new report${fed.added === 1 ? "" : "s"})` : ""}.`);

/** The sources saved on a post (written by the server when it was drafted). */
function savedSources(notes: unknown): SourceNote[] {
  const raw = (notes as { sources?: unknown } | null)?.sources;
  return (Array.isArray(raw) ? raw : []).filter((x): x is SourceNote => !!x && typeof x === "object" && typeof (x as SourceNote).reported === "string" && typeof (x as SourceNote).outlet === "string").slice(0, 8);
}

/** Rewrite one slide of a post from feedback on it (one small model call); the post is checked again. */
export async function regenerateTickerSlide(input: { projectId: string; postId: string; slide: number; feedback: string; version: number }): Promise<R> {
  if (!aiConfigured()) return { ok: false, error: "Writing posts isn't set up on this server." };
  const feedback = (input.feedback ?? "").replace(/\s+/g, " ").trim();
  if (feedback.length < 3) return { ok: false, error: "Say what should change on this slide, then regenerate." };
  if (!Number.isInteger(input.slide) || input.slide < 0 || input.slide > TICKER_ROLES.length) return { ok: false, error: "Unknown slide." };
  const sb = await supabaseServer();
  const { data: post } = await sb.from("ticker_posts").select("id, series_id, day, reading, slides, notes, version").eq("id", input.postId).eq("project_id", input.projectId).maybeSingle();
  if (!post) return { ok: false, error: "Post not found." };
  if (post.version !== input.version) return { ok: false, error: "Someone changed this post. Reload to see the latest." };
  const notes = (post.notes ?? {}) as { caption?: string; audience?: { id: string } | null; feedback?: { slide: number; text: string; at: string }[] };
  const reading = post.reading as Reading;
  const concept = await loadConcept(sb, input.projectId);
  let audience: Audience | null = null;
  if (notes.audience?.id) {
    const { data: au } = await sb.from("post_audiences").select("id, name, profile").eq("id", notes.audience.id).eq("project_id", input.projectId).is("archived_at", null).maybeSingle();
    audience = (au as Audience | null) ?? null;
  }
  const { context } = await worldContext(sb, input.projectId, reading.series);
  const { data: runId, error } = await sb.rpc("ticker_request", { p_project: input.projectId, p_series: post.series_id, p_day: post.day });
  if (error) return fail(error);
  const r = await reviseTickerSlide(String(runId), { postId: post.id, version: post.version, slide: input.slide, feedback, slides: post.slides as TickerSlide[],
    caption: notes.caption ?? "", reading, concept, audience, today: today(), context, earlier: Array.isArray(notes.feedback) ? notes.feedback : [], sources: savedSources(post.notes) });
  touch(input.projectId);
  return r.ok ? { ok: true, id: r.postId, note: `${input.slide === TICKER_ROLES.length ? "Caption" : `Slide ${input.slide + 1}`} rewritten from your feedback. Read the checks before approving.` } : { ok: false, error: r.error };
}

/** From the open-markets list: put the market on the board if it isn't there, read it, draft its post, then take it off the board. */
export async function draftMarketPost(input: { projectId: string; slug: string; source?: MarketSource; audienceId?: string | null }): Promise<R> {
  const source: MarketSource = isMarketSource(input.source) ? input.source : "polymarket";
  const ref = cleanRef(source, input.slug ?? "");
  if (!ref) return { ok: false, error: "Unknown market." };
  const sb = await supabaseServer();
  const find = async () => (await sb.from("ticker_series").select("id").eq("project_id", input.projectId).eq("adapter", source).eq("ref", ref).is("archived_at", null).maybeSingle()).data?.id as string | undefined;
  let seriesId = await find();
  if (!seriesId) {
    const added = await addTickerNumber({ projectId: input.projectId, adapter: source, ref });
    if (!added.ok) return added;
    seriesId = added.id ?? (await find());
  }
  if (!seriesId) return { ok: false, error: "That market couldn't be added to the board." };
  const r = await writeTicker({ projectId: input.projectId, seriesId, audienceId: input.audienceId ?? null });
  if (!r.ok) return r;
  // A market picked from the list is on the board only to get its post: once drafted, it leaves.
  const { error } = await sb.rpc("ticker_series_set", { p_project: input.projectId, p_id: seriesId, p_action: "remove" });
  touch(input.projectId);
  return error ? r : { ...r, note: `${r.note ?? "Draft ready."} The market left the board now that it has a post.` };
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
  const caption = text(TICKER_ROLES.length) || buildCaption(reading, slides[2].text, (post.notes as { feed?: string } | null)?.feed);
  const checks = checkTicker(slides, reading, today(), caption, savedSources(post.notes));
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

/** Delete a post that was set aside. A post that reached Instagram is kept. */
export async function deleteTicker(input: { projectId: string; postId: string }): Promise<R> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ticker_post_delete", { p_project: input.projectId, p_post: input.postId });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: "Deleted." };
}
