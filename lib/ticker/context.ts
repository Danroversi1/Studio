// What the Ticker's writer reads besides the number: recent reports from the film's World
// feed that bear on what is measured, and passages from the film's own Knowledge Base.
// Choosing them is plain word matching (no model). Pure functions are unit-tested.
import type { supabaseServer } from "../supabase/server";
import { headlineOf, STANDING_LABEL, storyWords, type Story } from "../knowledge/stories";
import { fetchPublic } from "../knowledge/fetch";
import { parseFeed } from "../knowledge/feed";
import { cleanQuery, NEWS_SEARCH } from "../knowledge/watch";
import { loadWorldStories } from "../posts/data";
import type { SeriesInfo } from "./reading";

type Db = Awaited<ReturnType<typeof supabaseServer>>;

export interface WorldNote { headline: string; outlets: string[]; date: string; standing: string; /** Found by the news search for this draft, not in the film's World feed. */ searched?: boolean }
export interface KnowledgeNote { title: string; text: string }
export interface TickerContext { world: WorldNote[]; knowledge: KnowledgeNote[] }
export const NO_CONTEXT: TickerContext = { world: [], knowledge: [] };

// Words every number's label shares; they say nothing about which news is related.
const GENERIC = new Set("daily download downloads average price rental story stories mentioning last hour hours market odds end best model before after above below month day january february march april may june july august september october november december 2026 2027 2028 have had".split(" "));
// Capitalized in labels, but too common in a technology feed to pick a report on their own.
const WEAK = new Set("ai sdk python javascript npm api hacker news".split(" "));

export interface Subject { /** Names in the label ("anthropic", "bitcoin"), most important first. */ names: string[]; /** Every meaningful word. */ words: string[]; /** A quoted search phrase: all of its words are required. */ phrase: boolean; /** What to search the news for ("Riemann Hypothesis", "Anthropic"); "" when the label names nothing. */ query: string }

/** What a number is about, from its own label: the names in it, or the phrase it searches for. */
export function seriesSubject(info: Pick<SeriesInfo, "label" | "meta">): Subject {
  const quoted = info.label.match(/[“"]([^”"]{2,60})[”"]/)?.[1];
  if (quoted) { const words = storyWords(quoted); return { names: [], words, phrase: words.length > 0, query: words.length ? `"${cleanQuery(quoted).replace(/"/g, "")}"` : "" }; }
  const text = `${info.label} ${info.meta?.event ?? ""}`;
  const keep = (w: string) => !GENERIC.has(w) && !/^\d+$/.test(w);
  const words = storyWords(text).filter(keep).slice(0, 16);
  // A name: a word written with a capital (or a digit, like H100) that doesn't open the label.
  const names: string[] = [], asWritten: string[] = [];
  text.split(/[^\p{L}\p{N}’']+/u).forEach((tok, i) => {
    if (i === 0 || !/^[\p{Lu}]/u.test(tok)) return;
    for (const w of storyWords(tok)) if (keep(w) && !WEAK.has(w) && words.includes(w) && !names.includes(w)) { names.push(w); asWritten.push(tok.replace(/[’']s$/, "")); }
  });
  return { names, words, phrase: false, query: cleanQuery(asWritten.slice(0, 3).join(" ")) };
}
/** The words that identify what a number measures, for finding the film's own research about it. */
export const seriesTerms = (info: Pick<SeriesInfo, "label" | "meta">) => seriesSubject(info).words;

/**
 * World stories about the number's subject, from the last `days` days. A story counts when it
 * has the label's leading name (or two of its names), or every word of a quoted phrase; a label
 * with no names needs two of its words. More names first, then more words, then the newest.
 */
export function pickWorld(subject: Subject, stories: Story[], today: string, limit = 5, days = 21): WorldNote[] {
  if (!subject.words.length || !stories.length) return [];
  const since = Date.parse(`${today}T00:00:00Z`) - days * 86400_000;
  return stories.map((s) => {
    const has = new Set(storyWords(s.headline));
    const names = subject.names.filter((n) => has.has(n)).length, words = subject.words.filter((w) => has.has(w)).length;
    const ok = subject.phrase ? words === subject.words.length
      : subject.names.length ? has.has(subject.names[0]) || names >= 2
      : words >= 2;
    return { s, ok, names, words };
  }).filter((x) => x.ok && Date.parse(x.s.latest) >= since)
    .sort((a, b) => b.names - a.names || b.words - a.words || Date.parse(b.s.latest) - Date.parse(a.s.latest))
    .slice(0, limit)
    .map(({ s }) => ({ headline: s.headline.slice(0, 220), outlets: s.outlets.slice(0, 4), date: s.first.slice(0, 10), standing: STANDING_LABEL[s.standing] }));
}

/** Headlines from a news search, as notes: this week's, not already in the list, each marked as found by search. Pure. */
export function searchedNotes(items: { title: string; outlet?: string | null; published_at: string | null }[], have: WorldNote[], subject: Subject, today: string, limit = 4): WorldNote[] {
  const since = Date.parse(`${today}T00:00:00Z`) - 8 * 86400_000;
  const seen = have.map((h) => new Set(storyWords(h.headline)));
  const out: WorldNote[] = [];
  for (const it of items) {
    const at = it.published_at ? Date.parse(it.published_at) : NaN;
    if (!Number.isFinite(at) || at < since) continue;
    const { headline, outlet } = headlineOf({ title: it.title, outlet: it.outlet ?? null });
    const w = storyWords(headline);
    // The search engine matches loosely: keep headlines that really carry the subject.
    const has = new Set(w);
    const about = subject.phrase ? subject.words.every((x) => has.has(x)) : subject.names.length ? subject.names.some((n) => has.has(n)) : subject.words.filter((x) => has.has(x)).length >= 2;
    if (!about || w.length < 3) continue;
    // The same story again (its words beyond the subject's own largely repeat one already listed).
    const rest = w.filter((x) => !subject.words.includes(x));
    if (seen.some((sw) => { const shared = rest.filter((x) => sw.has(x)).length; return rest.length === 0 || (shared >= 2 && shared >= Math.ceil(rest.length * 0.6)); })) continue;
    seen.push(has);
    out.push({ headline: headline.slice(0, 220), outlets: outlet ? [outlet] : [], date: new Date(at).toISOString().slice(0, 10), standing: STANDING_LABEL.single, searched: true });
    if (out.length >= limit) break;
  }
  return out;
}

/** Search the news for the number's subject (Google News, the last 7 days). No key, no model; fails quietly. */
export async function searchNews(subject: Subject): Promise<{ title: string; outlet?: string | null; published_at: string | null }[]> {
  if (!subject.query) return [];
  try {
    const p = new URLSearchParams({ q: `${subject.query} when:7d`, hl: "en-US", gl: "US", ceid: "US:en" });
    const r = await fetchPublic(`${NEWS_SEARCH}?${p}`, { timeoutMs: 8000, maxBytes: 2_000_000, accept: "application/rss+xml, application/xml, text/xml" });
    if (r.status !== 200) return [];
    return (parseFeed(r.body, { maxItems: 30, maxContent: 0 })?.items ?? []).map((i) => ({ title: i.title, outlet: i.outlet ?? null, published_at: i.published_at }));
  } catch { return []; }
}

/** Plain running text: no front matter, no markdown marks, single spaces. */
export const plain = (t: string | null | undefined) => (t ?? "").replace(/^\s*---\r?\n[\s\S]*?\r?\n---\s*/, "").replace(/^#{1,6}\s+/gm, "").replace(/[*_`>]+/g, "").replace(/\s+/g, " ").trim();

/** The part of a long text that talks about the terms (around the first mention), else its opening. */
export function passage(content: string, terms: string[], len = 700): string {
  const text = content.replace(/\s+/g, " ").trim();
  if (text.length <= len) return text;
  const low = text.toLowerCase();
  let at = -1;
  for (const t of terms) { const w = t.replace(/[^\p{L}\p{N}]/gu, ""); const i = w ? low.search(new RegExp(`(^|[^\\p{L}\\p{N}])${w}`, "u")) : -1; if (i >= 0 && (at < 0 || i < at)) at = i; }
  if (at < 0) return `${text.slice(0, len).replace(/\s+\S*$/, "")}…`;
  const from = Math.max(0, at - Math.floor(len / 3));
  const start = from === 0 ? 0 : text.indexOf(" ", from) + 1;
  return `${start > 0 ? "…" : ""}${text.slice(start, start + len).replace(/\s+\S*$/, "")}…`;
}

/** The film's own research for the writer: items that mention the number's words first, then the
 *  longest. Of each: how it opens (what the research is about) and the part that mentions the number. */
export function pickKnowledge(items: { title: string | null; content: string | null; director_note?: string | null }[], terms: string[], limit = 4, len = 1600): KnowledgeNote[] {
  return items.map((i, at) => {
    const body = [plain(i.director_note), plain(i.content)].filter(Boolean).join(" ");
    const low = `${plain(i.title)} ${body}`.toLowerCase();
    return { at, title: plain(i.title).slice(0, 160), body, hits: terms.filter((t) => low.includes(t)).length };
  }).filter((i) => i.body.length >= 80)
    .sort((a, b) => b.hits - a.hits || b.body.length - a.body.length || a.at - b.at)
    .slice(0, limit).map((i) => {
      const open = Math.floor(len * 0.4);
      const head = passage(i.body, [], open), about = passage(i.body, terms, len - open);
      // Both when the mention sits beyond the opening; otherwise one longer passage.
      return { title: i.title, text: i.body.length <= len ? i.body : about.startsWith("…") ? `${head} ${about}` : passage(i.body, terms, len) };
    });
}

/** Keep only the sources the writer says it used that were really given to it. */
export function drewOn(raw: unknown, ctx: TickerContext): string[] {
  const given = new Map<string, string>();
  for (const w of ctx.world) given.set(w.headline.toLowerCase(), `${w.searched ? "News" : "World"}: ${w.headline}${w.outlets.length ? ` (${w.outlets.slice(0, 2).join(", ")}, ${w.date})` : ` (${w.date})`}`);
  for (const k of ctx.knowledge) given.set(k.title.toLowerCase(), `Knowledge Base: ${k.title}`);
  const out: string[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    const key = typeof x === "string" ? x.replace(/^(world|news|knowledge base|kb)\s*:\s*/i, "").trim().toLowerCase() : "";
    const hit = key && (given.get(key) ?? [...given].find(([k]) => k.startsWith(key.slice(0, 40)) || key.startsWith(k.slice(0, 40)))?.[1]);
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out.slice(0, 5);
}

/** World reports and Knowledge Base passages for one number (as the signed-in user; RLS applies). */
export async function loadTickerContext(sb: Db, projectId: string, info: SeriesInfo, today: string, opts: { search?: boolean } = {}): Promise<TickerContext> {
  const subject = seriesSubject(info);
  const [{ stories }, found, { data: world }, { data: rich }] = await Promise.all([
    loadWorldStories(sb, projectId),
    // A one-off news search only when the World couldn't follow the subject itself.
    opts.search === false ? Promise.resolve([]) : searchNews(subject),
    sb.from("knowledge_collections").select("id").eq("project_id", projectId).eq("kind", "world").is("archived_at", null).maybeSingle(),
    sb.from("knowledge_items").select("id, source_id, title, content, director_note").eq("project_id", projectId).is("archived_at", null)
      .in("content_status", ["full_text", "excerpt"]).order("updated_at", { ascending: false }).limit(60),
  ]);
  // The Knowledge Base proper: research with real text that isn't part of the World news feed.
  let inWorld = new Set<string>();
  if (world) {
    const { data: members } = await sb.from("knowledge_collection_members").select("source_id, item_id").eq("collection_id", world.id);
    inWorld = new Set(((members ?? []) as { source_id: string | null; item_id: string | null }[]).flatMap((m) => [m.source_id, m.item_id]).filter((x): x is string => !!x));
  }
  const own = ((rich ?? []) as { id: string; source_id: string; title: string | null; content: string | null; director_note: string | null }[])
    .filter((i) => !inWorld.has(i.id) && !inWorld.has(i.source_id));
  const fromWorld = pickWorld(subject, stories, today);
  return { world: [...fromWorld, ...searchedNotes(found, fromWorld, subject, today)], knowledge: pickKnowledge(own, subject.words) };
}
