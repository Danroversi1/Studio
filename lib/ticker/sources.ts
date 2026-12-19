// The Ticker's sources: where each number comes from and how to read it. Pure (no network, no
// database, no model), so every parser is tested against the real formats.
//
//   polymarket  prediction-market odds for one yes/no market (a price set by traders)
//   kalshi      the same, from Kalshi's public market data (a regulated US exchange)
//   pypi        daily downloads of a Python package (pypistats.org)
//   npm         daily downloads of an npm package (api.npmjs.org)
//   hn          Hacker News stories matching a word in the last 24 hours (Algolia search)
//
// What these services answer is untrusted data: numbers are read as numbers, text is kept as
// text, nothing is executed or obeyed.
export type Adapter = "polymarket" | "kalshi" | "pypi" | "npm" | "hn";
/** The sources a prediction market can come from. */
export type MarketSource = "polymarket" | "kalshi";
export const MARKET_SOURCES: MarketSource[] = ["polymarket", "kalshi"];
export const isMarketSource = (a: unknown): a is MarketSource => a === "polymarket" || a === "kalshi";
export type Kind = "market" | "signal";
export type Unit = "%" | "count";
export interface Point { day: string; value: number }

export const ADAPTERS: Record<Adapter, { kind: Kind; unit: Unit; source: string; what: string }> = {
  polymarket: { kind: "market", unit: "%", source: "Polymarket", what: "Market odds are a price set by traders, not a forecast." },
  kalshi: { kind: "market", unit: "%", source: "Kalshi", what: "Market odds are a price set by traders, not a forecast." },
  pypi: { kind: "signal", unit: "count", source: "PyPI Stats", what: "Downloads count installs, including automated ones, not people." },
  npm: { kind: "signal", unit: "count", source: "npm", what: "Downloads count installs, including automated ones, not people." },
  hn: { kind: "signal", unit: "count", source: "Hacker News", what: "Counts stories whose title or text matches the word, relevant or not." },
};

const enc = encodeURIComponent;
const PKG = /^(@[a-z0-9][a-z0-9._-]*\/)?[A-Za-z0-9][A-Za-z0-9._-]{0,100}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{2,180}$/;
/** A Kalshi market or event ticker, e.g. KXELONMARS-99 or KXNBAGAME-26DEC11LALBOS-LAL. */
const TICKER = /^[A-Z0-9][A-Z0-9._-]{1,120}$/;

/** A reference is only ever placed in a fixed address on the source's own host. */
export function cleanRef(adapter: Adapter, raw: string): string | null {
  const r = raw.trim();
  if (adapter === "polymarket") {
    // Accept a pasted polymarket.com link and keep its last path part.
    const m = /polymarket\.com\/(?:event\/[^/?#]+\/|market\/)?([a-z0-9-]+)(?:[?#].*)?$/i.exec(r);
    const slug = (m ? m[1] : r).toLowerCase();
    return SLUG.test(slug) ? slug : null;
  }
  if (adapter === "kalshi") {
    // Accept a pasted kalshi.com link (…/markets/<series>/<name>/<ticker>) and keep its last path part.
    const m = /kalshi\.com\/(?:markets|events)\/(?:[^?#]*\/)?([A-Za-z0-9._-]+)\/?(?:[?#].*)?$/i.exec(r);
    const t = (m ? m[1] : r).toUpperCase();
    return TICKER.test(t) && !t.includes("..") ? t : null;
  }
  if (adapter === "pypi") { const p = r.toLowerCase().replace(/_/g, "-"); return PKG.test(p) && !p.startsWith("@") ? p : null; }
  if (adapter === "npm") { const p = r.toLowerCase(); return PKG.test(p) ? p : null; }
  const w = r.replace(/\s+/g, " ");
  return /^[\p{L}\p{N}][\p{L}\p{N} .+#-]{0,39}$/u.test(w) ? w : null;
}

// Kalshi documents external-api.kalshi.com as its preferred host and keeps this one supported;
// this one is the host checked against live answers.
const KALSHI = "https://api.elections.kalshi.com/trade-api/v2";

export const URLS = {
  market: (slug: string) => `https://gamma-api.polymarket.com/markets?slug=${enc(slug)}`,
  history: (token: string) => `https://clob.polymarket.com/prices-history?market=${enc(token)}&interval=1m&fidelity=1440`,
  events: (tag: string, limit = 25) => `https://gamma-api.polymarket.com/events?closed=false&tag_slug=${enc(tag)}&order=volume24hr&ascending=false&limit=${limit}`,
  /** Open events whose text matches a word, for subjects Polymarket has no topic for. Answers { events: [...] }. */
  search: (word: string, limit = 25) => `https://gamma-api.polymarket.com/public-search?q=${enc(word)}&limit_per_type=${limit}&events_status=active`,
  /** Kalshi's public market data (no account needed). Answers { market }. */
  kalshiMarket: (ticker: string) => `${KALSHI}/markets/${enc(ticker)}`,
  /** One event; with its markets it answers { event, markets: [...] }. */
  kalshiEvent: (ticker: string, nested = false) => `${KALSHI}/events/${enc(ticker)}${nested ? "?with_nested_markets=true" : ""}`,
  /** Every series (a recurring question, e.g. "NBA game winner"), optionally in one category, with its volume. */
  kalshiSeries: (category?: string) => `${KALSHI}/series?include_volume=true${category ? `&category=${enc(category)}` : ""}`,
  /** A series' open events with their markets. Answers { events: [...], cursor }. */
  kalshiEvents: (series: string, limit = 6) => `${KALSHI}/events?series_ticker=${enc(series)}&status=open&with_nested_markets=true&limit=${limit}`,
  /** Daily candles. Answers { candlesticks: [{ end_period_ts, price: { close_dollars }, yes_bid, yes_ask }] }. */
  kalshiHistory: (series: string, ticker: string, startS: number, endS: number) => `${KALSHI}/series/${enc(series)}/markets/${enc(ticker)}/candlesticks?start_ts=${startS}&end_ts=${endS}&period_interval=1440`,
  pypi: (pkg: string) => `https://pypistats.org/api/packages/${enc(pkg)}/overall?mirrors=false`,
  npm: (pkg: string) => `https://api.npmjs.org/downloads/range/last-month/${pkg.startsWith("@") ? `@${enc(pkg.slice(1).split("/")[0])}/${enc(pkg.split("/")[1] ?? "")}` : enc(pkg)}`,
  hn: (word: string, sinceEpoch: number) => `https://hn.algolia.com/api/v1/search_by_date?tags=story&query=${enc(word)}&hitsPerPage=0&numericFilters=${enc(`created_at_i>${sinceEpoch}`)}`,
};

/** Where a reader can see the number for themselves. */
export function pageFor(adapter: Adapter, ref: string, eventSlug?: string | null): string {
  if (adapter === "polymarket") return `https://polymarket.com/event/${enc(eventSlug || ref)}`;
  // For Kalshi the third part is the series ticker; the series page lists its open markets.
  if (adapter === "kalshi") return `https://kalshi.com/markets/${enc((eventSlug || ref.split("-")[0]).toLowerCase())}`;
  if (adapter === "pypi") return `https://pypistats.org/packages/${enc(ref)}`;
  if (adapter === "npm") return `https://www.npmjs.com/package/${ref}`;
  return `https://hn.algolia.com/?query=${enc(ref)}&type=story&dateRange=last24h`;
}

const num = (v: unknown): number | null => { const n = typeof v === "string" && v.trim() !== "" ? Number(v) : typeof v === "number" ? v : NaN; return Number.isFinite(n) ? n : null; };
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const list = (v: unknown): unknown[] => { if (Array.isArray(v)) return v; if (typeof v === "string") { try { const j = JSON.parse(v); return Array.isArray(j) ? j : []; } catch { return []; } } return []; };
const dayOf = (epochS: number) => new Date(epochS * 1000).toISOString().slice(0, 10);
const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const pct = (p: number) => Math.round(p * 1000) / 10;

export interface Market {
  /** Where the market is listed. */ source: MarketSource;
  /** Polymarket: the market's slug. Kalshi: the market ticker. */ slug: string; question: string; event: string; eventSlug: string; /** Yes price, 0–100. */ value: number;
  /** Polymarket: the Yes token (for its price history). Kalshi: the series ticker. */ token: string;
  /** Dollars traded (Polymarket). */ volume: number | null;
  /** Contracts traded (Kalshi counts contracts, each paying $1, not dollars). */ contracts?: number | null;
  ends: string | null; closed: boolean;
}

/** One market object from Polymarket's catalogue. Only two-outcome Yes/No markets are read. */
export function readMarket(m: unknown, event?: { title?: unknown; slug?: unknown }): Market | null {
  if (!m || typeof m !== "object") return null;
  const o = m as Record<string, unknown>;
  const outcomes = list(o.outcomes).map((x) => String(x).toLowerCase());
  const prices = list(o.outcomePrices).map(num);
  const tokens = list(o.clobTokenIds).map((x) => String(x));
  if (outcomes.length !== 2 || outcomes[0] !== "yes" || outcomes[1] !== "no" || prices[0] == null || !/^\d{6,90}$/.test(tokens[0] ?? "")) return null;
  const slug = str(o.slug, 200).toLowerCase(), question = str(o.question, 240);
  if (!SLUG.test(slug) || question.length < 8) return null;
  const ev = (Array.isArray(o.events) ? o.events[0] : null) as Record<string, unknown> | null;
  const ends = typeof o.endDate === "string" && !Number.isNaN(Date.parse(o.endDate)) ? new Date(o.endDate).toISOString() : null;
  return {
    source: "polymarket", slug, question, event: str(event?.title ?? ev?.title, 240) || question, eventSlug: str(event?.slug ?? ev?.slug, 200).toLowerCase() || slug,
    value: pct(Math.min(1, Math.max(0, prices[0]!))), token: tokens[0], volume: num(o.volumeNum) ?? num(o.volume), ends, closed: o.closed === true || o.active === false,
  };
}

/** The answer to /markets?slug=… (an array with one market). */
export function parseMarket(json: unknown): Market | null {
  return Array.isArray(json) && json.length ? readMarket(json[0]) : null;
}

/** Daily closes from /prices-history: the last price seen on each UTC day, 0–100. */
export function parseHistory(json: unknown): Point[] {
  const h = (json as { history?: unknown })?.history;
  if (!Array.isArray(h)) return [];
  const byDay = new Map<string, number>();
  for (const x of h as { t?: unknown; p?: unknown }[]) {
    const t = num(x?.t), p = num(x?.p);
    if (t == null || p == null || t < 1_000_000_000 || p < 0 || p > 1) continue;
    byDay.set(dayOf(t), pct(p));   // history is in time order; the last of the day wins
  }
  return [...byDay].map(([day, value]) => ({ day, value })).sort((a, b) => a.day.localeCompare(b.day));
}

// Markets a daily feed shouldn't turn into content: death, violence, war, crime, illness,
// and who wins an election. The Ticker is about technology, not people's misfortune.
const OFF_LIMITS = /\b(die[sd]?|dead|death|kill(ed|s|ing)?|assassinat\w*|murder\w*|shoot(ing|s)?|shot|attack\w*|bomb\w*|war|invade[sd]?|invasion|strike[s]? on|nuke|nuclear weapon\w*|terror\w*|hostage\w*|arrest(ed|s)?|indict\w*|convict\w*|jail(ed)?|prison|guilty|sentenced?|charged with|suicide|overdose|cancer|diagnos\w*|hospitali[sz]\w*|pandemic|outbreak|election|elected|nominee|nomination|primary|president(ial)?|win the (house|senate|presidency)|impeach\w*|resign\w*)\b/i;
export const marketAllowed = (question: string) => !OFF_LIMITS.test(question);

/**
 * Candidates from /events?tag_slug=…: open yes/no markets that are still undecided (3–97%)
 * and within the limits above, busiest events first, at most three markets per event.
 */
export function parseEvents(json: unknown): Market[] {
  if (!Array.isArray(json)) return [];
  const out: Market[] = [];
  for (const e of json as Record<string, unknown>[]) {
    if (!e || typeof e !== "object" || e.closed === true) continue;
    const ms = (Array.isArray(e.markets) ? e.markets : []).map((m) => readMarket(m, e)).filter((m): m is Market => !!m)
      .filter((m) => !m.closed && m.value >= 3 && m.value <= 97 && marketAllowed(m.question) && marketAllowed(m.event))
      .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)).slice(0, 3);
    out.push(...ms);
  }
  const seen = new Set<string>();
  return out.filter((m) => !seen.has(m.slug) && !!seen.add(m.slug)).slice(0, 40);
}

// ---- Kalshi ----

const dollars = (v: unknown) => { const n = num(v); return n != null && n >= 0 && n <= 1 ? n : null; };

/**
 * One market from Kalshi, with the event it belongs to. Only binary (yes/no) markets are read.
 * The Yes price is the middle of the best bid and ask when the spread is tight, else the last trade.
 */
export function readKalshiMarket(m: unknown, event?: { title?: unknown; series_ticker?: unknown; event_ticker?: unknown; markets?: unknown }): Market | null {
  if (!m || typeof m !== "object") return null;
  const o = m as Record<string, unknown>;
  const ticker = str(o.ticker, 130).toUpperCase();
  if (o.market_type !== "binary" || !TICKER.test(ticker)) return null;
  const bid = dollars(o.yes_bid_dollars), ask = dollars(o.yes_ask_dollars), last = dollars(o.last_price_dollars);
  const price = bid != null && ask != null && ask > 0 && ask >= bid && ask - bid <= 0.1 ? (bid + ask) / 2 : last != null && last > 0 ? last : bid != null && ask != null && ask > 0 ? (bid + ask) / 2 : null;
  if (price == null) return null;
  const evTitle = str(event?.title, 240), own = str(o.title, 240), side = str(o.yes_sub_title, 120);
  // Unknown (a market read by itself): its Yes side may be what tells it apart.
  const many = Array.isArray(event?.markets) ? event!.markets.length > 1 : true;
  // A market's own title is often the event's ("Lakers at Celtics Winner?"); the Yes side names which one.
  const question = own.length >= 8 && own !== evTitle ? own : evTitle && many && side ? `${evTitle} (${side})` : own.length >= 8 ? own : evTitle;
  if (question.length < 8) return null;
  const eventTicker = str(event?.event_ticker ?? o.event_ticker, 130).toUpperCase();
  const series = str(event?.series_ticker, 130).toUpperCase() || eventTicker.split("-")[0] || ticker.split("-")[0];
  const ends = typeof o.close_time === "string" && !Number.isNaN(Date.parse(o.close_time)) ? new Date(o.close_time).toISOString() : null;
  const contracts = num(o.volume_fp);
  return {
    source: "kalshi", slug: ticker, question, event: evTitle || question, eventSlug: eventTicker || ticker, value: pct(price), token: series,
    volume: null, contracts: contracts != null && contracts >= 0 ? contracts : null, ends, closed: !(o.status === "active" || o.status === "open"),
  };
}

/** Candidates from Kalshi's open events: same rules as Polymarket's (undecided, allowed, three per event, busiest first). */
export function parseKalshiEvents(events: unknown): Market[] {
  if (!Array.isArray(events)) return [];
  const out: Market[] = [];
  for (const e of events as Record<string, unknown>[]) {
    if (!e || typeof e !== "object") continue;
    const ms = (Array.isArray(e.markets) ? e.markets : []).map((m) => readKalshiMarket(m, e)).filter((m): m is Market => !!m)
      .filter((m) => !m.closed && m.value >= 3 && m.value <= 97 && marketAllowed(m.question) && marketAllowed(m.event))
      .sort((a, b) => (b.contracts ?? 0) - (a.contracts ?? 0)).slice(0, 3);
    out.push(...ms);
  }
  const seen = new Set<string>();
  return out.filter((m) => !seen.has(m.slug) && !!seen.add(m.slug)).slice(0, 40);
}

/** Daily closes from Kalshi's candlesticks, 0–100: the last trade of the day, else the bid/ask middle. */
export function parseKalshiHistory(json: unknown): Point[] {
  const c = (json as { candlesticks?: unknown })?.candlesticks;
  if (!Array.isArray(c)) return [];
  const byDay = new Map<string, number>();
  for (const x of c as Record<string, unknown>[]) {
    const t = num(x?.end_period_ts);
    if (t == null || t < 1_000_000_000) continue;
    const close = (k: string) => dollars((x[k] as { close_dollars?: unknown } | null)?.close_dollars);
    const bid = close("yes_bid"), ask = close("yes_ask");
    const p = close("price") ?? (bid != null && ask != null && ask > 0 ? (bid + ask) / 2 : null);
    if (p == null) continue;
    byDay.set(dayOf(t - 1), pct(p));   // a daily candle ends at midnight UTC: it belongs to the day before
  }
  return [...byDay].map(([day, value]) => ({ day, value })).sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * How each topic in the menu is looked up on Kalshi, which files its markets in series by category
 * (with tags) rather than by Studio's topics. Words narrow a category, or search every series.
 */
export const KALSHI_TOPICS: Record<string, { category?: string; tags?: string[]; words?: string[] }> = {
  ai: { category: "Science and Technology", tags: ["AI"], words: ["ai", "artificial intelligence", "openai", "anthropic", "chatgpt", "gemini", "llm", "agi"] },
  tech: { category: "Science and Technology" },
  openai: { words: ["openai", "chatgpt", "sam altman"] },
  anthropic: { words: ["anthropic", "claude"] },
  compute: { words: ["compute", "gpu", "nvidia", "chip", "chips", "semiconductor", "data center", "data centers"] },
  quantum: { words: ["quantum"] },
  "search-fusion": { words: ["fusion"] },
  "big-tech": { category: "Science and Technology", tags: ["Big Tech & Business"] },
  science: { category: "Science and Technology" },
  economy: { category: "Economics" },
  crypto: { category: "Crypto" },
  culture: { category: "Entertainment" },
  sports: { category: "Sports" },
};

/** The topic's lookup: a mapped one, or the words of a typed category ("search-<words>"). */
export function kalshiTopic(tag: string): { category?: string; tags?: string[]; words?: string[] } | null {
  if (KALSHI_TOPICS[tag]) return KALSHI_TOPICS[tag];
  if (tag.startsWith("search-") && tag.length > 8) return { words: [tag.slice(7).replace(/-/g, " ")] };
  return null;
}

/** From Kalshi's series list: the busiest series that fit the topic (by category tag or by word). */
export function pickKalshiSeries(json: unknown, topic: { tags?: string[]; words?: string[] }, max = 12): string[] {
  const list = (json as { series?: unknown })?.series;
  if (!Array.isArray(list)) return [];
  const words = (topic.words ?? []).map((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu"));
  const out: { ticker: string; volume: number }[] = [];
  for (const s of list as Record<string, unknown>[]) {
    const ticker = str(s?.ticker, 130).toUpperCase();
    if (!TICKER.test(ticker)) continue;
    const tags = Array.isArray(s.tags) ? s.tags.map((t) => str(t, 80)) : [];
    const title = str(s.title, 240);
    const byTag = !!topic.tags?.length && tags.some((t) => topic.tags!.includes(t));
    const byWord = words.some((w) => w.test(title) || tags.some((t) => w.test(t)));
    if (topic.tags?.length || words.length ? !(byTag || byWord) : false) continue;
    if (!marketAllowed(title)) continue;
    out.push({ ticker, volume: num(s.volume_fp) ?? num(s.volume) ?? 0 });
  }
  return out.sort((a, b) => b.volume - a.volume).slice(0, max).map((s) => s.ticker);
}

/** pypistats "overall" (mirrors excluded): one count per day. Today's partial day is dropped. */
export function parsePypi(json: unknown, today: string): Point[] {
  const d = (json as { data?: unknown })?.data;
  if (!Array.isArray(d)) return [];
  return (d as { category?: unknown; date?: unknown; downloads?: unknown }[])
    .filter((x) => x?.category === "without_mirrors" && isDay(x.date) && x.date < today && num(x.downloads) != null && num(x.downloads)! >= 0)
    .map((x) => ({ day: x.date as string, value: num(x.downloads)! })).sort((a, b) => a.day.localeCompare(b.day)).slice(-90);
}

/** npm "range/last-month": one count per day. Today's partial day is dropped. */
export function parseNpm(json: unknown, today: string): Point[] {
  const d = (json as { downloads?: unknown })?.downloads;
  if (!Array.isArray(d)) return [];
  return (d as { day?: unknown; downloads?: unknown }[])
    .filter((x) => isDay(x?.day) && (x.day as string) < today && num(x.downloads) != null && num(x.downloads)! >= 0)
    .map((x) => ({ day: x.day as string, value: num(x.downloads)! })).sort((a, b) => a.day.localeCompare(b.day));
}

/** Algolia's count of matching Hacker News stories. */
export function parseHn(json: unknown): number | null {
  const n = num((json as { nbHits?: unknown })?.nbHits);
  return n != null && n >= 0 ? Math.round(n) : null;
}

/** Signals offered on the desk (anything else can be typed in). */
export const SIGNAL_PRESETS: { adapter: Exclude<Adapter, MarketSource>; ref: string; label: string }[] = [
  { adapter: "pypi", ref: "anthropic", label: "Daily downloads of Anthropic's Python SDK" },
  { adapter: "pypi", ref: "openai", label: "Daily downloads of OpenAI's Python SDK" },
  { adapter: "pypi", ref: "google-genai", label: "Daily downloads of Google's Gen AI Python SDK" },
  { adapter: "pypi", ref: "transformers", label: "Daily downloads of Hugging Face Transformers" },
  { adapter: "pypi", ref: "mcp", label: "Daily downloads of the Model Context Protocol Python SDK" },
  { adapter: "npm", ref: "@anthropic-ai/sdk", label: "Daily downloads of Anthropic's JavaScript SDK" },
  { adapter: "npm", ref: "openai", label: "Daily downloads of OpenAI's JavaScript SDK" },
  { adapter: "npm", ref: "ai", label: "Daily downloads of the Vercel AI SDK" },
  { adapter: "hn", ref: "AI", label: "Hacker News stories mentioning “AI” in the last 24 hours" },
  { adapter: "hn", ref: "AI agents", label: "Hacker News stories mentioning “AI agents” in the last 24 hours" },
];

/** The label for a typed-in signal. */
export function defaultLabel(adapter: Exclude<Adapter, MarketSource>, ref: string): string {
  return adapter === "hn" ? `Hacker News stories mentioning “${ref}” in the last 24 hours` : `Daily downloads of ${ref} (${adapter === "pypi" ? "Python" : "npm"})`;
}

// A topic is one of Polymarket's own tags, or "search-<word>" where Polymarket has no tag (it has
// none for fusion): then its open events are searched for the word instead.
export const MARKET_TAGS: [string, string][] = [["ai", "AI"], ["tech", "Tech"], ["openai", "OpenAI"], ["anthropic", "Anthropic"], ["compute", "Computing"], ["quantum", "Quantum"], ["search-fusion", "Fusion"], ["big-tech", "Big Tech"], ["science", "Science"], ["economy", "Economy"], ["crypto", "Crypto"], ["culture", "Culture"], ["sports", "Sports"]];

/** A category a person adds: the menu value Polymarket is searched with ("search-<words>"), or null if it can't be one. */
export function topicTag(label: string): string | null {
  const slug = label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 33).replace(/-+$/, "");
  return slug.length >= 2 ? `search-${slug}` : null;
}
/** Studio's topics followed by the film's own, without repeats. */
export function marketTopics(own: string[]): { tag: string; label: string; own: boolean }[] {
  const out = MARKET_TAGS.map(([tag, label]) => ({ tag, label, own: false }));
  for (const label of own) {
    const tag = topicTag(label);
    if (tag && !out.some((t) => t.tag === tag || t.label.toLowerCase() === label.toLowerCase())) out.push({ tag, label, own: true });
  }
  return out;
}

// The v2 endpoint returns epoch seconds and fractions. Ignore settlement points.
export function parseWindowHistory(json:unknown, from:number, to:number) {
  const body=json as {data?: {timestamp:number;price:number;resolution_seconds:number}[];pagination?:{has_more?:boolean}};
  if (!Array.isArray(body?.data) || body.pagination?.has_more !== false) throw Error("Incomplete price history");
  return parseHistory({history:body.data.filter(p=>p?.resolution_seconds>0 && p.timestamp>=from && p.timestamp<to)
    .map(p=>({t:p.timestamp,p:p.price}))});
}
