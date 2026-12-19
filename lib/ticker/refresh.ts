// SERVER ONLY. The Ticker's daily read: fetch each number on every film's board from its
// public source and store one value per day. No model. Each number is independent: a failure
// keeps its earlier readings, is recorded with the reason, and doesn't stop the others.
import { supabaseService } from "../supabase/server";
import { FetchError, fetchPublic } from "../knowledge/fetch";
import { kalshiTopic, parseEvents, parseHistory, parseWindowHistory, parseHn, parseKalshiEvents, parseKalshiHistory, parseMarket, parseNpm, parsePypi, pickKalshiSeries, readKalshiMarket, URLS, type Adapter, type Market, type MarketSource, type Point } from "./sources";

const today = () => new Date().toISOString().slice(0, 10);

export class NotFound extends Error {}

async function getJson(url: string, maxBytes = 4_000_000, timeoutMs = 15_000): Promise<unknown> {
  let last: unknown;
  for (let i = 0; i < 2; i++) {   // one retry
    try {
      const r = await fetchPublic(url, { timeoutMs, maxBytes, accept: "application/json" });
      if (r.status === 200) return JSON.parse(r.body);
      last = r.status === 404 ? new NotFound("The source doesn't have that (it answered 404).") : new Error(`The source answered ${r.status}.`);
      if (r.status < 500 && r.status !== 429) break;
    } catch (e) { last = e instanceof SyntaxError ? new Error("The source answered, but not with data.") : e; }
    await new Promise((res) => setTimeout(res, 1200));
  }
  throw last instanceof Error ? last : new Error("The source couldn't be reached.");
}

export interface SeriesRead { points: Point[]; meta?: Record<string, unknown>; ended?: boolean }

/** Read one number from its source: its recent daily values (and, for a market, its details). */
export async function readSeries(adapter: Adapter, ref: string): Promise<SeriesRead> {
  const day = today();
  if (adapter === "polymarket") {
    const m = parseMarket(await getJson(URLS.market(ref)));
    if (!m) throw new Error("That isn't a yes/no market Polymarket lists.");
    const history = parseHistory(await getJson(URLS.history(m.token)).catch(() => null)).filter((p) => p.day < day);
    const meta = { event: m.event, event_slug: m.eventSlug, volume: m.volume, ends: m.ends, question: m.question };
    return { points: m.closed ? history : [...history, { day, value: m.value }], meta, ended: m.closed };
  }
  if (adapter === "kalshi") {
    const m = await kalshiMarket(ref);
    if (!m) throw new Error("That isn't a yes/no market Kalshi lists.");
    const now = Math.floor(Date.now() / 1000);
    const history = parseKalshiHistory(await getJson(URLS.kalshiHistory(m.token, m.slug, now - 90 * 86400, now)).catch(() => null)).filter((p) => p.day < day);
    const meta = { event: m.event, event_slug: m.eventSlug, series: m.token, contracts: m.contracts ?? null, ends: m.ends, question: m.question };
    return { points: m.closed ? history : [...history, { day, value: m.value }], meta, ended: m.closed };
  }
  if (adapter === "pypi") return { points: parsePypi(await getJson(URLS.pypi(ref)), day) };
  if (adapter === "npm") return { points: parseNpm(await getJson(URLS.npm(ref)), day) };
  const n = parseHn(await getJson(URLS.hn(ref, Math.floor(Date.now() / 1000) - 86400)));
  return { points: n == null ? [] : [{ day, value: n }] };
}

type Row = { id: string; project_id: string; adapter: Adapter; ref: string; meta: Record<string, unknown> | null };
export interface TickerRefresh { read: number; failed: number; errors: { ref: string; error: string }[] }

/**
 * Read every number that's due (not paused, not removed). One fetch per source address is
 * shared between films that watch the same number.
 */
export async function refreshTicker(opts: { projectId?: string; seriesIds?: string[]; limit?: number; budgetMs?: number } = {}): Promise<TickerRefresh> {
  const db = supabaseService();
  const started = Date.now();
  let q = db.from("ticker_series").select("id, project_id, adapter, ref, meta").is("archived_at", null).eq("paused", false)
    .order("last_attempt_at", { ascending: true, nullsFirst: true }).limit(opts.limit ?? 200);
  if (opts.projectId) q = q.eq("project_id", opts.projectId);
  if (opts.seriesIds?.length) q = q.in("id", opts.seriesIds);
  const { data } = await q;
  const rows = (data ?? []) as Row[];
  const result: TickerRefresh = { read: 0, failed: 0, errors: [] };
  const shared = new Map<string, Promise<SeriesRead>>();
  for (let i = 0; i < rows.length; i += 4) {
    if (Date.now() - started > (opts.budgetMs ?? 60_000)) break;
    await Promise.all(rows.slice(i, i + 4).map(async (s) => {
      const now = new Date().toISOString();
      const key = `${s.adapter}:${s.ref}`;
      if (!shared.has(key)) shared.set(key, readSeries(s.adapter, s.ref));
      try {
        const r = await shared.get(key)!;
        if (!r.points.length) throw new Error("The source answered, but there was no reading in it.");
        const { error } = await db.from("ticker_points").upsert(r.points.slice(-120).map((p) => ({ series_id: s.id, project_id: s.project_id, day: p.day, value: p.value, fetched_at: now })), { onConflict: "series_id,day" });
        if (error) throw new Error(error.message);
        await db.from("ticker_series").update({ last_attempt_at: now, last_success_at: now, last_error: r.ended ? "This market has closed. Its readings are kept; no new ones will come." : null,
          ...(r.ended ? { paused: true } : {}), ...(r.meta ? { meta: { ...(s.meta ?? {}), ...r.meta } } : {}) }).eq("id", s.id);
        result.read++;
      } catch (e) {
        const msg = (e instanceof Error ? e.message : "Couldn't be read.").slice(0, 300);
        await db.from("ticker_series").update({ last_attempt_at: now, last_error: msg }).eq("id", s.id);
        result.failed++;
        result.errors.push({ ref: s.ref, error: msg });
      }
    }));
  }
  return result;
}

/** Open, undecided yes/no markets under one of Polymarket's topics, busiest first. */
// Sports leagues (NBA, NFL…) list every game as an event carrying dozens of markets (spreads,
// totals, player props), so 25 of them can weigh well over the 4 MB a reading is allowed. The
// list of open markets may be bigger, and if even that is too much, fewer events are asked for.
const DISCOVERY_MAX_BYTES = 24_000_000;
const DISCOVERY_LIMITS = [25, 8];

export async function findMarkets(tag: string, get: (url: string, maxBytes?: number) => Promise<unknown> = getJson): Promise<Market[]> {
  if (!/^[a-z0-9-]{2,40}$/.test(tag)) return [];
  for (const limit of DISCOVERY_LIMITS) {
    try {
      if (tag.startsWith("search-")) return parseEvents((await get(URLS.search(tag.slice(7).replace(/-/g, " "), limit), DISCOVERY_MAX_BYTES) as { events?: unknown } | null)?.events);
      return parseEvents(await get(URLS.events(tag, limit), DISCOVERY_MAX_BYTES));
    } catch (e) {
      if (!(e instanceof FetchError && e.kind === "too_large") || limit === DISCOVERY_LIMITS.at(-1)) throw e;
    }
  }
  return [];
}

/**
 * Open markets on Kalshi for a topic: the busiest series that fit it, then their open events.
 * One series failing doesn't lose the others.
 */
const KALSHI_SERIES = 12;
export async function findKalshiMarkets(tag: string, get: (url: string, maxBytes?: number, timeoutMs?: number) => Promise<unknown> = getJson): Promise<Market[]> {
  if (!/^[a-z0-9-]{2,40}$/.test(tag)) return [];
  const topic = kalshiTopic(tag);
  if (!topic) return [];
  // The whole series list (for a word search) is a few megabytes; it may take longer than one reading.
  const series = pickKalshiSeries(await get(URLS.kalshiSeries(topic.category), DISCOVERY_MAX_BYTES, 30_000), topic, KALSHI_SERIES);
  if (!series.length) return [];
  const answers = await Promise.allSettled(series.map((t) => get(URLS.kalshiEvents(t), DISCOVERY_MAX_BYTES)));
  const events = answers.flatMap((a) => (a.status === "fulfilled" && Array.isArray((a.value as { events?: unknown } | null)?.events) ? (a.value as { events: unknown[] }).events : []));
  if (!events.length && answers.every((a) => a.status === "rejected")) throw (answers[0] as PromiseRejectedResult).reason;
  return parseKalshiEvents(events);
}

/**
 * One Kalshi market by its ticker. A pasted link names its event: an event with a single
 * market is that market; one with several can't say which, so it isn't read.
 */
export async function kalshiMarket(ticker: string): Promise<Market | null> {
  let market: unknown = null;
  try { market = ((await getJson(URLS.kalshiMarket(ticker))) as { market?: unknown } | null)?.market ?? null; }
  catch (e) { if (!(e instanceof NotFound)) throw e; }
  if (market) {
    const et = String((market as { event_ticker?: unknown }).event_ticker ?? "");
    const event = et ? ((await getJson(URLS.kalshiEvent(et)).catch(() => null)) as { event?: Record<string, unknown> } | null)?.event : undefined;
    return readKalshiMarket(market, event ? { ...event, markets: undefined } : { event_ticker: et });
  }
  type EventAnswer = { event?: Record<string, unknown>; markets?: unknown };
  const ev = await getJson(URLS.kalshiEvent(ticker, true)).then((j) => j as EventAnswer | null, (e) => { if (e instanceof NotFound) return null; throw e; });
  const ms = Array.isArray(ev?.markets) ? ev!.markets : Array.isArray(ev?.event?.markets) ? (ev!.event!.markets as unknown[]) : [];
  return ev?.event && ms.length === 1 ? readKalshiMarket(ms[0], { ...ev.event, markets: ms }) : null;
}

/** One market by its address, slug or ticker, to put on the board. */
export async function lookupMarket(slug: string, source: MarketSource = "polymarket"): Promise<Market | null> {
  if (source === "kalshi") return kalshiMarket(slug);
  return parseMarket(await getJson(URLS.market(slug)));
}

// Explicit historical windows, independent of the regular daily refresh.
export async function historicalReadings(m: Market, start:string,end:string){
 const from=Date.parse(start)/1000,to=Date.parse(end)/1000;
 if(!Number.isFinite(from+to)||to<=from||to-from>7*86400)throw Error("Invalid history window");
 if(m.source==="kalshi")return parseKalshiHistory(await getJson(URLS.kalshiHistory(m.token,m.slug,from,to)));
 const url=new URL("https://data-api.polymarket.com/v2/prices-history");
 url.search=new URLSearchParams({token_id:m.token,start:String(from),end:String(to)}).toString();
 return parseWindowHistory(await getJson(url.href),from,to);
}
