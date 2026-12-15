// Ticker posts: one number a day, no narrator. Pure and deterministic (unit-tested): no model,
// no network.
//
//   slide 1  the number, what it measures, and how it moved      — facts, built by this code
//   slide 2  where it has been, the source, what it is and isn't — facts, built by this code
//   slide 3  one line of meaning                                 — the only written part
//   slide 4  follow for tomorrow's number                        — the feed's own line
//
// The model writes only slide 3. Every figure on slides 1–2 comes from stored readings, so a
// post can't show a number the source didn't give. The checks run on every draft and every
// edit; a failing "block" check stops approval.
import { ADAPTERS, type Adapter, type Kind, type Point, type Unit } from "./sources";

export const TICKER_ROLES = ["number", "context", "meaning", "follow"] as const;
export type TickerRole = (typeof TICKER_ROLES)[number];
export const TICKER_LABEL: Record<TickerRole, string> = { number: "1 · The number", context: "2 · Where it's been", meaning: "3 · The explanation", follow: "4 · Follow for more" };
export const TICKER_LIMIT: Record<TickerRole, number> = { number: 220, context: 440, meaning: 460, follow: 180 };
export const DEFAULT_FOLLOW = "One number a day. Follow for tomorrow's.";
/** Drawn under the follow line on the last slide: shares and saves reach more people than a follow ask alone. */
export const SHARE_LINE = "Send this to someone who'd want it. Save for later.";
export const CAPTION_MAX = 2200;

export interface TickerSlide { role: TickerRole; text: string }
export interface Check { id: string; ok: boolean; block: boolean; message: string }
export interface SeriesInfo { id: string; kind: Kind; adapter: Adapter; ref: string; label: string; unit: Unit; source_name: string; source_url: string | null; meta?: { volume?: number | null; /** Kalshi: contracts traded. */ contracts?: number | null; ends?: string | null; event?: string | null } }

/** What a post is built from (stored with the post as it was). */
export interface Reading {
  series: SeriesInfo; day: string;
  /** The headline figure: today's odds, or the 7-day daily average for download counts. */
  value: number; basis: "latest" | "avg7";
  /** What it is compared with (about a week earlier), and the move: points for %, percent for counts. */
  before: { day: string; value: number } | null; change: number | null;
  range: { lo: number; hi: number; days: number } | null;
  spark: number[]; points: number;
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Compact figures a phone can show: 71%, 8.9M, 412K, 1,204. */
export function fmt(value: number, unit: Unit): string {
  if (unit === "%") return `${value >= 99.5 || value <= 0.5 || Number.isInteger(round1(value)) ? Math.round(value) : round1(value)}%`;
  const a = Math.abs(value);
  if (a >= 1e9) return `${round1(value / 1e9)}B`;
  if (a >= 1e6) return `${round1(value / 1e6)}M`;
  if (a >= 1e4) return `${Math.round(value / 1e3)}K`;
  return Math.round(value).toLocaleString("en-US");
}
export const fmtDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * The reading for a day, from a series' stored points. Download counts swing with the week
 * (weekends are quiet), so their figure is the average of the last 7 days against the 7 days
 * before. Odds and story counts are the day's own value against the value a week earlier
 * (the nearest earlier reading within 3 days of it).
 */
export function readingFor(series: SeriesInfo, points: Point[], day?: string): Reading | null {
  const pts = points.filter((p) => Number.isFinite(p.value) && (!day || p.day <= day)).sort((a, b) => a.day.localeCompare(b.day));
  const last = pts[pts.length - 1];
  if (!last) return null;
  const smooth = series.adapter === "pypi" || series.adapter === "npm";
  const window = (end: string) => pts.filter((p) => p.day > addDays(end, -7) && p.day <= end).map((p) => p.value);
  let value = last.value, basis: Reading["basis"] = "latest", before: Reading["before"] = null;
  if (smooth) {
    const now = window(last.day);
    if (now.length >= 5) { value = mean(now); basis = "avg7"; }
    const prev = window(addDays(last.day, -7));
    if (basis === "avg7" && prev.length >= 5) before = { day: addDays(last.day, -7), value: mean(prev) };
  } else {
    const target = addDays(last.day, -7);
    const cand = pts.filter((p) => p.day <= target && p.day >= addDays(target, -3)).pop();
    if (cand) before = cand;
  }
  const change = !before ? null : series.unit === "%" ? round1(value - before.value) : before.value > 0 ? round1(((value - before.value) / before.value) * 100) : null;
  const recent = pts.filter((p) => p.day > addDays(last.day, -30));
  const vals = recent.map((p) => p.value);
  return {
    series, day: last.day, value: series.unit === "%" ? round1(value) : Math.round(value), basis,
    before: before ? { day: before.day, value: series.unit === "%" ? round1(before.value) : Math.round(before.value) } : null, change,
    range: vals.length >= 5 ? { lo: Math.min(...vals), hi: Math.max(...vals), days: vals.length } : null,
    spark: vals.slice(-30), points: pts.length,
  };
}

/** "Up 9 points in a week." / "Down 12% on the week before." / "Unchanged from a week ago." */
export function moveLine(r: Reading): string {
  if (r.change == null) return r.points < 8 ? "First readings; no week-on-week move yet." : "";
  const pc = r.series.unit === "%";
  const size = Math.abs(r.change);
  if (size < (pc ? 0.5 : 1)) return pc ? "Unchanged from a week ago." : "Level with the week before.";
  const n = pc ? `${size % 1 ? size : Math.round(size)} point${size === 1 ? "" : "s"}` : `${size >= 10 ? Math.round(size) : size}%`;
  return `${r.change > 0 ? "Up" : "Down"} ${n} ${pc ? "in a week" : r.basis === "avg7" ? "on the week before" : "on a week ago"}.`;
}

/** How big today's move is, on one scale for odds and counts (for "biggest move on the board"). */
export const moveSize = (r: Reading) => (r.change == null ? 0 : r.series.unit === "%" ? Math.abs(r.change) / 5 : Math.abs(r.change) / 10);
export function biggestMove(readings: Reading[]): Reading | null {
  const moved = readings.filter((r) => moveSize(r) > 0).sort((a, b) => moveSize(b) - moveSize(a));
  return moved[0] ?? null;
}

const money = (n: number) => `$${fmt(n, "count")}`;

export function numberSlide(r: Reading): string {
  const s = r.series;
  const figure = s.unit === "%" ? fmt(r.value, "%") : `${fmt(r.value, "count")}${r.basis === "avg7" ? " a day" : ""}`;
  // "First readings…" stays on the board list; on the slide it fills the space and says nothing.
  return [figure, s.kind === "market" ? `Market odds: ${s.label}` : s.label, r.change == null ? "" : moveLine(r)].filter(Boolean).join("\n");
}

/** Lines on slide 1 that only say there is no move yet (posts saved before Dec 15 carry one). */
export const isFillerLine = (s: string) => /^First readings\b/i.test(s.trim());

/**
 * Slide 1's hook: why the number matters now, taken from the explanation's first sentence (the
 * world event), so slide 1 opens on the news and the figure follows. "" when the explanation is
 * empty or its first sentence is too long to read at a glance. Pure.
 */
export function hookLine(meaning: string, max = 140): string {
  const t = meaning.replace(/\s+/g, " ").trim();
  if (!t) return "";
  // A sentence ends at . ! or ? followed by a space and a capital, so "$4.1M" and "U.S. markets" don't cut it.
  const m = t.match(/^.+?[.!?](?=\s+[A-Z"“(]|$)/);
  const first = (m ? m[0] : t).trim();
  return first.length <= max ? first : "";
}

export function contextSlide(r: Reading): string {
  const s = r.series, u = s.unit;
  const lines: string[] = [];
  if (r.basis === "avg7") lines.push(`Average of the last 7 days.${r.before ? ` The week before: ${fmt(r.before.value, u)} a day.` : ""}`);
  else if (r.before) lines.push(`${fmtDay(r.before.day).replace(/, \d{4}$/, "")}: ${fmt(r.before.value, u)}.`);
  if (r.range) lines.push(`${r.range.days}-day range${r.basis === "avg7" ? " (daily)" : ""}: ${fmt(r.range.lo, u)} to ${fmt(r.range.hi, u)}.`);
  if (s.kind === "market") {
    const bits = [s.meta?.volume ? `${money(s.meta.volume)} traded so far` : s.meta?.contracts ? `${fmt(s.meta.contracts, "count")} contracts traded so far` : "", s.meta?.ends ? `resolves ${fmtDay(s.meta.ends.slice(0, 10))}` : ""].filter(Boolean).join("; ");
    if (bits) lines.push(`${bits[0].toUpperCase()}${bits.slice(1)}.`);
  }
  lines.push(`Source: ${s.source_name}, ${fmtDay(r.day)}.`);
  lines.push(ADAPTERS[s.adapter].what);
  return lines.join("\n");
}

export function assembleTicker(r: Reading, w: { meaning: string; follow?: string | null }): TickerSlide[] {
  return [
    { role: "number", text: numberSlide(r) },
    { role: "context", text: contextSlide(r) },
    { role: "meaning", text: w.meaning.trim() },
    { role: "follow", text: (w.follow ?? "").trim() || DEFAULT_FOLLOW },
  ];
}

/** An article the explanation was built from: found by the writer's research, or a report from the film's World feed. */
export interface SourceNote { outlet: string; date: string; reported: string; bears: string; url: string | null; title?: string }
export const hostOfUrl = (u: string | null) => { try { return u ? new URL(u).hostname.replace(/^www\./, "") : ""; } catch { return ""; } };
/** One source as a caption line: "Reuters, Dec 7: what it reported. How it bears. reuters.com". */
export function sourceLine(x: SourceNote): string {
  const end = (t: string) => (t && !/[.!?]$/.test(t) ? `${t}.` : t);
  const when = /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? fmtDay(x.date).replace(/, \d{4}$/, "") : x.date;
  return [`${[x.outlet, when].filter(Boolean).join(", ")}:`, end(x.reported), end(x.bears), hostOfUrl(x.url)].filter(Boolean).join(" ");
}

/** The caption: the written analysis (or, without one, the text of slide 3), then what code
 *  knows for certain: the number's own source and where to see it, the articles the explanation
 *  was built from (up to three, each with what it reported), what the measure is, and the
 *  feed's line. The facts at the end are never cut to make room. */
export function buildCaption(r: Reading, analysis: string, feedName?: string | null, reports: string[] = [], sources: SourceNote[] = []): string {
  const s = r.series;
  const own = `${s.source_name}${s.source_url ? ` (${s.source_url})` : ""}, read ${fmtDay(r.day)}.`;
  const tailWith = (lines: string[]) => [
    sources.length ? ["Sources", `- ${own}`, ...lines.map((x) => `- ${x}`)].join("\n") : `Source: ${own}`,
    ADAPTERS[s.adapter].what,
    !sources.length && reports.length ? `Related reporting: ${reports.join("; ")}.` : "",
    feedName?.trim() ? `${feedName.trim()}: one number a day.` : "",
  ].filter(Boolean).join("\n\n").slice(0, 1500);
  const body = analysis.trim();
  const top = sources.slice(0, 3);
  // Make room for the analysis before cutting it: first each source in full, then without the
  // "why it matters" sentence, then only what the first two reported.
  const tails = [tailWith(top.map(sourceLine)), tailWith(top.map((x) => sourceLine({ ...x, bears: "" }))), tailWith(top.slice(0, 2).map((x) => sourceLine({ ...x, bears: "" })))];
  const tail = tails.find((t) => body.length + t.length + 2 <= CAPTION_MAX) ?? tails[tails.length - 1];
  const room = CAPTION_MAX - tail.length - 2;
  let cut = body;
  if (body.length > room) {
    // Still too long: end on a whole sentence, never mid-word.
    const part = body.slice(0, room);
    const end = Math.max(part.lastIndexOf(". "), part.lastIndexOf(".\n"), part.lastIndexOf("? "), part.lastIndexOf("! "));
    cut = end > room * 0.5 ? part.slice(0, end + 1) : `${part.slice(0, room - 1).replace(/\s+\S*$/, "")}…`;
  }
  return [cut.trim(), tail].filter(Boolean).join("\n\n");
}

const numbersIn = (s: string) => [...s.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, "").replace(/\.0+$/, ""));
const FIRST_PERSON = /(^|[^\p{L}])(i|i'm|i've|i'd|i'll|me|my|mine|we|we're|we've|our|ours|us)([^\p{L}]|$)/iu;
const TRADE = /\b(bet(s|ting)?|wager\w*|gambl\w*|buy(ing)?|sell(ing)?|short(ing)?|go long|stake[sd]?|put (your |some )?money|free money|easy money|payout|profit\w*)\b/i;
// Reporting words that only look like trading advice ("a sell-off", "short-term", "in short") or
// like a narrator ("US", "AI").
const DESCRIPTIVE = /\b(sell-?offs?|sold[- ]off|short[- ](term|lived|run|of|supply|notice)|in short|shortfalls?|shortages?|buy-?backs?|buyouts?|best[- ]sell\w*|stakeholders?|profit(s|ability)? (rose|fell|grew|margin\w*|warning\w*)|for-profit|non-?profit)\b/gi;
const tradeWord = (t: string) => TRADE.exec(t.replace(DESCRIPTIVE, " "))?.[0];
const hasNarrator = (t: string) => FIRST_PERSON.test(t.replace(/https?:\/\/\S+/g, " ").replace(/\bU\.?S\.?\b/g, " "));
const CERTAIN = /\b(will|is going to|are going to|guarantee[sd]?|certain(ly)?|inevitabl[ey]|no doubt)\b/i;

/**
 * Checks on a ticker post. Blocks: wrong slides, a slide over its length or empty, slide 1
 * without the stored figure, slide 2 without the source (or, for markets, without saying
 * odds aren't a forecast), a narrator ("I", "we"), any push to bet or trade, a reading too
 * old to post as today's. Warnings: a figure in the written parts that the reading doesn't
 * contain; a market outcome stated as certain.
 */
export function checkTicker(slides: TickerSlide[], r: Reading, today: string, caption?: string, sources: SourceNote[] = []): Check[] {
  const out: Check[] = [];
  const add = (id: string, ok: boolean, block: boolean, message: string) => out.push({ id, ok, block, message });
  const roles = slides.map((s) => s.role).join(",");
  add("shape", roles === TICKER_ROLES.join(","), true, roles === TICKER_ROLES.join(",") ? "Four slides in order." : "A ticker post needs the four slides in order.");
  for (const s of slides) {
    const len = s.text.trim().length;
    if (!len) add(`empty-${s.role}`, false, true, `${TICKER_LABEL[s.role]} is empty.`);
    else if (len > TICKER_LIMIT[s.role]) add(`long-${s.role}`, false, true, `${TICKER_LABEL[s.role]} is ${len} characters; keep it under ${TICKER_LIMIT[s.role]}.`);
  }
  if (!out.some((c) => c.id.startsWith("long-") || c.id.startsWith("empty-"))) add("length", true, true, "Every slide fits on a phone screen.");
  const text = (role: TickerRole) => slides.find((s) => s.role === role)?.text ?? "";

  const figure = fmt(r.value, r.series.unit);
  const hasFigure = text("number").includes(figure);
  add("figure", hasFigure, true, hasFigure ? `Slide 1 shows the stored reading (${figure}).` : `Slide 1 must show the reading as stored: ${figure}.`);

  const named = text("context").toLowerCase().includes(r.series.source_name.toLowerCase());
  add("source", named, true, named ? `Slide 2 names the source (${r.series.source_name}).` : `Slide 2 must name the source: ${r.series.source_name}.`);
  if (r.series.kind === "market") {
    const said = /not a forecast|not a prediction|not predictions/i.test(text("context"));
    add("odds", said, true, said ? "Slide 2 says odds are a price, not a forecast." : "Slide 2 must say that market odds are a price, not a forecast.");
  }

  const written = `${text("meaning")} ${text("follow")}`;
  const narrator = hasNarrator(text("meaning"));
  add("voice", !narrator, true, narrator ? "Slide 3 speaks as “I” or “we”. The ticker has no narrator." : "No narrator: the post speaks about the number, not about itself.");
  const trade = tradeWord(written);
  add("trade", !trade, true, trade ? `“${trade}” reads as a push to bet or trade. The ticker reports; it never advises.` : "Nothing urges anyone to bet, buy or sell.");

  if (caption != null) {
    // A caption reports what traders and sources did, so a trading word there is a prompt to look, not a block.
    const capVoice = hasNarrator(caption), capTrade = tradeWord(caption);
    add("caption", !capVoice, true, capVoice ? "The caption speaks as “I” or “we”. The ticker has no narrator." : "The caption has no narrator.");
    add("caption-trade", !capTrade, false, capTrade ? `The caption uses “${capTrade}”. Fine when it describes what traders did; check it isn't telling the reader to bet or trade.` : "Nothing in the caption urges anyone to bet, buy or sell.");
  }

  const age = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${r.day}T00:00:00Z`)) / 86400_000);
  add("fresh", age <= 3, true, age <= 3 ? `The reading is from ${fmtDay(r.day)}.` : `The reading is ${age} days old (${fmtDay(r.day)}). Refresh the board and draft again.`);

  const known = new Set([r.value, r.before?.value, r.change, r.change == null ? null : Math.abs(r.change), r.range?.lo, r.range?.hi, r.range?.days, 7, 24, 30]
    .filter((n): n is number => n != null).flatMap((n) => [String(n), String(Math.round(n)), ...numbersIn(fmt(n, r.series.unit))]));
  for (const n of numbersIn(`${numberSlide(r)} ${contextSlide(r)} ${r.series.label}`)) known.add(n);
  // A figure one of the listed sources reported is not an invented one.
  for (const n of numbersIn(sources.map((x) => `${x.reported} ${x.title ?? ""}`).join(" "))) known.add(n);
  const loose = [...new Set(numbersIn(text("meaning")).filter((n) => !known.has(n)))];
  add("numbers", loose.length === 0, false, loose.length ? `Slide 3 uses ${loose.join(", ")}, which neither the reading nor a listed source contains. Check it's not an invented fact.` : "Every figure in slide 3 is in the reading or in a listed source.");
  if (r.series.kind === "market") {
    const sure = CERTAIN.exec(text("meaning"))?.[0];
    add("certainty", !sure, false, sure ? `Slide 3 says “${sure}”. Odds are what traders think today; check it doesn't state the outcome as settled.` : "The outcome isn't stated as settled.");
  }
  return out;
}

export const blocked = (checks: Check[]) => checks.some((c) => !c.ok && c.block);

/** The whole post as plain text, for copying into the image tool. */
export function tickerText(slides: TickerSlide[]): string {
  return slides.map((s, i) => `Slide ${i + 1}\n${s.text.trim()}`).join("\n\n");
}

/** Read the writer's JSON answer: { meaning, why, drew_on }. */
export function readTickerAnswer(text: string): { meaning: string; caption: string; why: string[]; drew_on: string[]; sources: unknown } | null {
  const a = text.indexOf("{"), z = text.lastIndexOf("}");
  if (a < 0 || z <= a) return null;
  try {
    const d = JSON.parse(text.slice(a, z + 1)) as Record<string, unknown>;
    const meaning = typeof d.meaning === "string" ? d.meaning.replace(/\s+/g, " ").trim() : "";
    if (!meaning) return null;
    const why = Array.isArray(d.why) ? d.why.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 240)).filter(Boolean).slice(0, 5) : [];
    return { meaning, caption: paragraphs(d.caption), why, drew_on: strings(d.drew_on), sources: d.sources ?? [] };
  } catch { return null; }
}
const strings = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string").map((v) => v.trim().slice(0, 300)).filter(Boolean).slice(0, 6) : []);

/** Running text in paragraphs: single spaces inside a paragraph, one blank line between them. */
export const paragraphs = (x: unknown) => (typeof x === "string" ? x.split(/\r?\n\s*\r?\n|\r?\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n\n").slice(0, 2400) : "");

/** Read a rewritten slide: { text, why, drew_on }. Line breaks are kept for the slides built in lines (1, 2 and 4); a caption keeps its paragraphs. */
export function readSlideAnswer(text: string, keepLines: boolean | "paragraphs"): { text: string; why: string[]; drew_on: string[]; sources: unknown } | null {
  const a = text.indexOf("{"), z = text.lastIndexOf("}");
  if (a < 0 || z <= a) return null;
  try {
    const d = JSON.parse(text.slice(a, z + 1)) as Record<string, unknown>;
    const raw = typeof d.text === "string" ? d.text : "";
    const out = (keepLines === "paragraphs" ? paragraphs(raw) : keepLines ? raw.split(/\r?\n/).map((l) => l.replace(/[ \t]+/g, " ").trim()).filter(Boolean).join("\n") : raw.replace(/\s+/g, " ").trim()).slice(0, 2400);
    if (!out) return null;
    const why = Array.isArray(d.why) ? d.why.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 240)).filter(Boolean).slice(0, 4) : [];
    return { text: out, why, drew_on: strings(d.drew_on), sources: d.sources ?? [] };
  } catch { return null; }
}

/** What a refresh did, in a sentence: how many numbers were read and how many now show a different latest value. Pure. */
export function refreshNote(read: number, failed: number, changed: number): string {
  const n = (k: number) => `${k} number${k === 1 ? "" : "s"}`;
  if (!read) return failed ? `None of the ${n(failed)} could be read (see the board).` : "There is nothing on the board to read.";
  const moved = changed === 0 ? "none changed since the last read" : changed === read ? (read === 1 ? "it changed" : "all changed") : `${changed} changed, ${read - changed} the same as the last read`;
  return `Read ${n(read)} just now: ${moved}.${changed < read ? " Download counts update once a day; market odds move through the day." : ""}${failed ? ` ${n(failed)} couldn't be read (see the board).` : ""}`;
}

/**
 * The sources the writer says it built on, kept only when they are real: an address the
 * search actually returned, or a report Studio gave it by headline. What it says they
 * reported is kept short. Pure.
 */
export function cleanSources(raw: unknown, found: { url: string; title: string }[], given: { headline: string; outlets: string[]; date: string }[], limit = 5): SourceNote[] {
  const key = (u: string) => { try { const x = new URL(u); return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/$/, "")}`.toLowerCase(); } catch { return ""; } };
  const byUrl = new Map(found.map((f) => [key(f.url), f]));
  const line = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
  const out: SourceNote[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    if (!x || typeof x !== "object") continue;
    const d = x as Record<string, unknown>;
    const reported = line(d.reported, 220);
    if (!reported) continue;
    const hit = typeof d.url === "string" && key(d.url) ? byUrl.get(key(d.url)) : undefined;
    const head = line(d.headline ?? d.title, 220).toLowerCase();
    const note = !hit && head ? given.find((g) => g.headline.toLowerCase() === head || (head.length >= 24 && g.headline.toLowerCase().startsWith(head.slice(0, 40)))) : undefined;
    if (!hit && !note) continue;
    const item: SourceNote = hit
      ? { outlet: line(d.outlet, 60) || hostOfUrl(hit.url), date: line(d.date, 24), reported, bears: line(d.bears, 180), url: hit.url, title: hit.title.slice(0, 220) }
      : { outlet: line(d.outlet, 60) || note!.outlets[0] || "", date: line(d.date, 24) || note!.date, reported, bears: line(d.bears, 180), url: null, title: note!.headline };
    if (!out.some((o) => (o.url && o.url === item.url) || (!o.url && !item.url && o.title === item.title))) out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}
