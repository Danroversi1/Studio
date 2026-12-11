// The Ticker's sources: where each number comes from and how to read it. Pure (no network, no
// database, no model), so every parser is tested against the real formats.
//
//   polymarket  prediction-market odds for one yes/no market (a price set by traders)
//   pypi        daily downloads of a Python package (pypistats.org)
//   npm         daily downloads of an npm package (api.npmjs.org)
//   hn          Hacker News stories matching a word in the last 24 hours (Algolia search)
//
// What these services answer is untrusted data: numbers are read as numbers, text is kept as
// text, nothing is executed or obeyed.
export type Adapter = "polymarket" | "pypi" | "npm" | "hn";
export type Kind = "market" | "signal";
export type Unit = "%" | "count";
export interface Point { day: string; value: number }

export const ADAPTERS: Record<Adapter, { kind: Kind; unit: Unit; source: string; what: string }> = {
  polymarket: { kind: "market", unit: "%", source: "Polymarket", what: "Market odds are a price set by traders, not a forecast." },
  pypi: { kind: "signal", unit: "count", source: "PyPI Stats", what: "Downloads count installs, including automated ones, not people." },
  npm: { kind: "signal", unit: "count", source: "npm", what: "Downloads count installs, including automated ones, not people." },
  hn: { kind: "signal", unit: "count", source: "Hacker News", what: "Counts stories whose title or text matches the word, relevant or not." },
};

const enc = encodeURIComponent;
const PKG = /^(@[a-z0-9][a-z0-9._-]*\/)?[A-Za-z0-9][A-Za-z0-9._-]{0,100}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{2,180}$/;

/** A reference is only ever placed in a fixed address on the source's own host. */
export function cleanRef(adapter: Adapter, raw: string): string | null {
  const r = raw.trim();
  if (adapter === "polymarket") {
    // Accept a pasted polymarket.com link and keep its last path part.
    const m = /polymarket\.com\/(?:event\/[^/?#]+\/|market\/)?([a-z0-9-]+)(?:[?#].*)?$/i.exec(r);
    const slug = (m ? m[1] : r).toLowerCase();
    return SLUG.test(slug) ? slug : null;
  }
  if (adapter === "pypi") { const p = r.toLowerCase().replace(/_/g, "-"); return PKG.test(p) && !p.startsWith("@") ? p : null; }
  if (adapter === "npm") { const p = r.toLowerCase(); return PKG.test(p) ? p : null; }
  const w = r.replace(/\s+/g, " ");
  return /^[\p{L}\p{N}][\p{L}\p{N} .+#-]{0,39}$/u.test(w) ? w : null;
}

export const URLS = {
  market: (slug: string) => `https://gamma-api.polymarket.com/markets?slug=${enc(slug)}`,
  history: (token: string) => `https://clob.polymarket.com/prices-history?market=${enc(token)}&interval=1m&fidelity=1440`,
  events: (tag: string, limit = 25) => `https://gamma-api.polymarket.com/events?closed=false&tag_slug=${enc(tag)}&order=volume24hr&ascending=false&limit=${limit}`,
  /** Open events whose text matches a word, for subjects Polymarket has no topic for. Answers { events: [...] }. */
  search: (word: string, limit = 25) => `https://gamma-api.polymarket.com/public-search?q=${enc(word)}&limit_per_type=${limit}&events_status=active`,
  pypi: (pkg: string) => `https://pypistats.org/api/packages/${enc(pkg)}/overall?mirrors=false`,
  npm: (pkg: string) => `https://api.npmjs.org/downloads/range/last-month/${pkg.startsWith("@") ? `@${enc(pkg.slice(1).split("/")[0])}/${enc(pkg.split("/")[1] ?? "")}` : enc(pkg)}`,
  hn: (word: string, sinceEpoch: number) => `https://hn.algolia.com/api/v1/search_by_date?tags=story&query=${enc(word)}&hitsPerPage=0&numericFilters=${enc(`created_at_i>${sinceEpoch}`)}`,
};

/** Where a reader can see the number for themselves. */
export function pageFor(adapter: Adapter, ref: string, eventSlug?: string | null): string {
  if (adapter === "polymarket") return `https://polymarket.com/event/${enc(eventSlug || ref)}`;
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
  slug: string; question: string; event: string; eventSlug: string; /** Yes price, 0–100. */ value: number; token: string;
  volume: number | null; ends: string | null; closed: boolean;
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
    slug, question, event: str(event?.title ?? ev?.title, 240) || question, eventSlug: str(event?.slug ?? ev?.slug, 200).toLowerCase() || slug,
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
export const SIGNAL_PRESETS: { adapter: Exclude<Adapter, "polymarket">; ref: string; label: string }[] = [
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
export function defaultLabel(adapter: Exclude<Adapter, "polymarket">, ref: string): string {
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
