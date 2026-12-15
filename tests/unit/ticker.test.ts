import { test } from "node:test";
import assert from "node:assert/strict";
import { ADAPTERS, cleanRef, marketAllowed, MARKET_TAGS, pageFor, parseEvents, parseHistory, parseHn, parseMarket, parseNpm, parsePypi, SIGNAL_PRESETS, URLS } from "../../lib/ticker/sources";
import { assembleTicker, biggestMove, blocked, buildCaption, checkTicker, contextSlide, fmt, hookLine, isFillerLine, moveLine, numberSlide, readingFor, readTickerAnswer, tickerText, type SeriesInfo } from "../../lib/ticker/reading";

// Shapes copied from the live services (2026-12-08), trimmed.
const MARKET = {
  id: "7276612", slug: "h100-average-rental-price-in-december-2026-above-3pt50",
  question: "Will the average Ornn H100 rental price in December 2026 be above $3.50?",
  outcomes: "[\"Yes\", \"No\"]", outcomePrices: "[\"0.036\", \"0.964\"]", volume: "43581.074796", volumeNum: 43581.074796,
  endDate: "2027-01-01T04:59:00Z", clobTokenIds: "[\"29302898612365575294699493804720399640657359243754498862469284142736533630555\", \"10151571111111111111111111111111111111111111111111111111111111111111111111111\"]",
  active: true, closed: false, events: [{ slug: "h100-average-rental-price-in-december-2026", title: "H100 average rental price in December 2026?" }],
};
const day = (n: number) => new Date(Date.UTC(2026, 11, 8) - n * 86400_000).toISOString().slice(0, 10);

test("a Polymarket market: yes price as a percentage, token, event, volume, end", () => {
  const m = parseMarket([MARKET])!;
  assert.equal(m.value, 3.6);
  assert.equal(m.slug, MARKET.slug);
  assert.equal(m.event, "H100 average rental price in December 2026?");
  assert.equal(m.eventSlug, "h100-average-rental-price-in-december-2026");
  assert.equal(m.volume, 43581.074796);
  assert.equal(m.ends, "2027-01-01T04:59:00.000Z");
  assert.match(m.token, /^2930289/);
  assert.equal(m.closed, false);
  assert.equal(parseMarket([]), null);
  assert.equal(parseMarket({ error: "x" }), null);
  // Only two-outcome Yes/No markets are read.
  assert.equal(parseMarket([{ ...MARKET, outcomes: "[\"Up\", \"Down\"]" }]), null);
  assert.equal(parseMarket([{ ...MARKET, outcomePrices: "not json" }]), null);
  assert.equal(parseMarket([{ ...MARKET, closed: true }])!.closed, true);
});

test("price history: the last price of each UTC day, in time order", () => {
  const h = parseHistory({ history: [{ t: 1795478417, p: 0.065 }, { t: 1795564814, p: 0.075 }, { t: 1795564900, p: 0.08 }, { t: "x", p: 1 }, { t: 1795651218, p: 7 }] });
  assert.deepEqual(h, [{ day: "2026-11-24", value: 6.5 }, { day: "2026-11-25", value: 8 }]);
  assert.deepEqual(parseHistory(null), []);
  assert.deepEqual(parseHistory({ history: "no" }), []);
});

test("market candidates: open, undecided, on-limits, three per event at most", () => {
  const mk = (slug: string, question: string, yes: number, volume: number, extra: object = {}) => ({ ...MARKET, slug, question, outcomePrices: JSON.stringify([String(yes), String(1 - yes)]), volumeNum: volume, events: undefined, ...extra });
  const events = [
    { title: "Which lab ships first?", slug: "which-lab-ships-first", closed: false, markets: [
      mk("lab-a-ships-first", "Will lab A ship first?", 0.4, 10), mk("lab-b-ships-first", "Will lab B ship first?", 0.3, 40), mk("lab-c-ships-first", "Will lab C ship first?", 0.2, 30),
      mk("lab-d-ships-first", "Will lab D ship first?", 0.1, 20), mk("lab-e-ships-first", "Will lab E ship first?", 0.001, 99), mk("lab-f-ships-first", "Will lab F ship first?", 0.5, 50, { closed: true }),
    ] },
    { title: "Founder news", slug: "founder-news", closed: false, markets: [mk("founder-arrested-by-june", "Will the founder be arrested by June?", 0.2, 500)] },
    { title: "Old", slug: "old", closed: true, markets: [mk("old-market-question", "Will the old thing happen?", 0.5, 5)] },
  ];
  const got = parseEvents(events);
  assert.deepEqual(got.map((m) => m.slug), ["lab-b-ships-first", "lab-c-ships-first", "lab-d-ships-first"]);
  assert.equal(got[0].event, "Which lab ships first?");
  assert.equal(got[0].eventSlug, "which-lab-ships-first");
  assert.deepEqual(parseEvents({ nope: 1 }), []);
});

test("markets about deaths, violence, crime, illness and election winners are off limits", () => {
  for (const q of ["Will the CEO die before 2028?", "Will X be arrested by March?", "Will there be a war over Taiwan in 2027?", "Who wins the 2028 presidential election?", "Will he be diagnosed with cancer?", "Will the senator resign?"]) assert.equal(marketAllowed(q), false, q);
  for (const q of ["Will OpenAI release GPT-6 before July?", "Will the average H100 rental price be above $3.50?", "Will Nvidia be the largest company by market cap on Dec 31?", "Will an AI model score above 90% on SWE-bench by June?"]) assert.equal(marketAllowed(q), true, q);
});

test("download counts: mirrors excluded, today's partial day dropped, in date order", () => {
  const pypi = { data: [{ category: "without_mirrors", date: "2026-12-07", downloads: 9000000 }, { category: "with_mirrors", date: "2026-12-07", downloads: 9900000 },
    { category: "without_mirrors", date: "2026-12-06", downloads: 6000000 }, { category: "without_mirrors", date: "2026-12-08", downloads: 100 }, { category: "without_mirrors", date: "bad", downloads: 1 }], package: "anthropic", type: "overall_downloads" };
  assert.deepEqual(parsePypi(pypi, "2026-12-08"), [{ day: "2026-12-06", value: 6000000 }, { day: "2026-12-07", value: 9000000 }]);
  const npm = { start: "2026-11-08", end: "2026-12-07", package: "openai", downloads: [{ downloads: 5137616, day: "2026-12-06" }, { downloads: 10718109, day: "2026-12-07" }, { downloads: 12, day: "2026-12-08" }] };
  assert.deepEqual(parseNpm(npm, "2026-12-08"), [{ day: "2026-12-06", value: 5137616 }, { day: "2026-12-07", value: 10718109 }]);
  assert.deepEqual(parsePypi({ error: "not found" }, "2026-12-08"), []);
  assert.equal(parseHn({ nbHits: 412, hits: [] }), 412);
  assert.equal(parseHn({ message: "bad" }), null);
});

test("references are cleaned before they go into a source address", () => {
  assert.equal(cleanRef("polymarket", "https://polymarket.com/event/which-lab/will-lab-a-ship-first?tid=1"), "will-lab-a-ship-first");
  assert.equal(cleanRef("polymarket", "Will-Lab-A-Ship-First"), "will-lab-a-ship-first");
  assert.equal(cleanRef("polymarket", "../../admin"), null);
  assert.equal(cleanRef("pypi", "Google_GenAI"), "google-genai");
  assert.equal(cleanRef("pypi", "a/../b"), null);
  assert.equal(cleanRef("npm", "@anthropic-ai/sdk"), "@anthropic-ai/sdk");
  assert.equal(cleanRef("npm", "openai?x=1"), null);
  assert.equal(cleanRef("hn", "  AI   agents "), "AI agents");
  assert.equal(cleanRef("hn", "x&numericFilters=1"), null);
  assert.equal(URLS.npm("@anthropic-ai/sdk"), "https://api.npmjs.org/downloads/range/last-month/@anthropic-ai/sdk");
  assert.equal(URLS.pypi("anthropic"), "https://pypistats.org/api/packages/anthropic/overall?mirrors=false");
  assert.match(URLS.hn("AI agents", 1796690000), /query=AI%20agents&hitsPerPage=0&numericFilters=created_at_i%3E1796690000$/);
  assert.equal(pageFor("polymarket", "will-lab-a-ship-first", "which-lab"), "https://polymarket.com/event/which-lab");
  for (const p of SIGNAL_PRESETS) assert.equal(cleanRef(p.adapter, p.ref), p.ref, p.ref);
  for (const a of Object.values(ADAPTERS)) assert.ok(a.what.length > 20 && (a.kind === "market") === (a.unit === "%"));
});

const market: SeriesInfo = { id: "s1", kind: "market", adapter: "polymarket", ref: "will-x-ship", label: "Will lab A ship model X before July?", unit: "%", source_name: "Polymarket", source_url: "https://polymarket.com/event/x",
  meta: { volume: 3531290.8, ends: "2027-07-01T04:59:00.000Z", event: "Model X" } };
const downloads: SeriesInfo = { id: "s2", kind: "signal", adapter: "pypi", ref: "anthropic", label: "Daily downloads of Anthropic's Python SDK", unit: "count", source_name: "PyPI Stats", source_url: "https://pypistats.org/packages/anthropic" };
const marketPoints = Array.from({ length: 30 }, (_, i) => ({ day: day(29 - i), value: i < 22 ? 58 + (i % 5) : 62 + (i - 22) * 1.5 }));   // ends 72.5 on Dec 8; Dec 1 = 62
const downloadPoints = Array.from({ length: 28 }, (_, i) => ({ day: day(28 - i), value: (i < 14 ? 6_000_000 : i < 21 ? 8_000_000 : 9_000_000) * ([5, 6].includes(new Date(`${day(28 - i)}T00:00:00Z`).getUTCDay()) ? 0.5 : 1) }));

test("a market reading: the day's odds against a week earlier, in points", () => {
  const r = readingFor(market, marketPoints)!;
  assert.equal(r.day, "2026-12-08");
  assert.equal(r.value, 72.5);
  assert.equal(r.basis, "latest");
  assert.deepEqual(r.before, { day: "2026-12-01", value: 62 });
  assert.equal(r.change, 10.5);
  assert.equal(moveLine(r), "Up 10.5 points in a week.");
  assert.deepEqual([r.range!.lo, r.range!.hi, r.range!.days], [58, 72.5, 30]);
  assert.equal(numberSlide(r), "72.5%\nMarket odds: Will lab A ship model X before July?\nUp 10.5 points in a week.");
  assert.equal(contextSlide(r), "Dec 1: 62%.\n30-day range: 58% to 72.5%.\n$3.5M traded so far; resolves Jul 1, 2027.\nSource: Polymarket, Dec 8, 2026.\nMarket odds are a price set by traders, not a forecast.");
  // A day in the past reads only what was known then.
  assert.equal(readingFor(market, marketPoints, "2026-12-01")!.value, 62);
  assert.equal(readingFor(market, []), null);
});

test("a downloads reading: 7-day average against the 7 days before, in percent (weekends don't fake a drop)", () => {
  const r = readingFor(downloads, downloadPoints)!;
  assert.equal(r.day, "2026-12-07");
  assert.equal(r.basis, "avg7");
  assert.equal(r.value, Math.round((9_000_000 * 5 + 4_500_000 * 2) / 7));
  assert.equal(r.before!.value, Math.round((8_000_000 * 5 + 4_000_000 * 2) / 7));
  assert.equal(r.change, 12.5);
  assert.equal(moveLine(r), "Up 13% on the week before.");
  assert.match(numberSlide(r), /^7\.7M a day\nDaily downloads of Anthropic's Python SDK\nUp 13% on the week before\.$/);
  assert.match(contextSlide(r), /^Average of the last 7 days\. The week before: 6\.9M a day\.\n28-day range \(daily\): 3M to 9M\.\nSource: PyPI Stats, Dec 7, 2026\.\nDownloads count installs/);
  // Too few days: the raw value, and no claimed move.
  const young = readingFor(downloads, downloadPoints.slice(-3))!;
  assert.equal(young.basis, "latest");
  assert.equal(young.change, null);
  assert.equal(moveLine(young), "First readings; no week-on-week move yet.");
  // …which the board list shows, but slide 1 leaves out: it fills space and says nothing.
  assert.doesNotMatch(numberSlide(young), /First readings/);
  assert.equal(numberSlide(young).split("\n").length, 2);
  assert.ok(isFillerLine("First readings; no week-on-week move yet.") && !isFillerLine("Up 3 points in a week."));
});

test("slide 1's hook is the explanation's first sentence, whole or not at all", () => {
  assert.equal(hookLine("Nvidia flagged that its partners were struggling to secure financing on December 10. The odds rose."), "Nvidia flagged that its partners were struggling to secure financing on December 10.");
  // Decimals and abbreviations don't end the sentence.
  assert.equal(hookLine("U.S. markets lost $4.1M in an hour. Then odds moved."), "U.S. markets lost $4.1M in an hour.");
  assert.equal(hookLine("One sentence with no stop"), "One sentence with no stop");
  assert.equal(hookLine(""), "");
  assert.equal(hookLine(`${"word ".repeat(40)}end. Next.`), "");   // too long to read at a glance
});

test("figures fit a phone, and the biggest move compares odds and counts on one scale", () => {
  assert.deepEqual([fmt(71, "%"), fmt(3.6, "%"), fmt(99.8, "%"), fmt(8_872_208, "count"), fmt(412_000, "count"), fmt(1204, "count"), fmt(2_300_000_000, "count")], ["71%", "3.6%", "100%", "8.9M", "412K", "1,204", "2.3B"]);
  const a = readingFor(market, marketPoints)!, b = readingFor(downloads, downloadPoints)!;
  assert.equal(biggestMove([b, a])!.series.id, "s1");   // 10.5 points outweighs 12.5%
  assert.equal(biggestMove([readingFor(downloads, downloadPoints.slice(-3))!]), null);
});

test("a clean post passes every check; the caption carries the source and what the number is", () => {
  const r = readingFor(market, marketPoints)!;
  const slides = assembleTicker(r, { meaning: "Traders have moved toward a launch before July over the past week, which suggests expectations are firming rather than settled.", follow: "" });
  assert.deepEqual(slides.map((s) => s.role), ["number", "context", "meaning", "follow"]);
  assert.equal(slides[3].text, "One number a day. Follow for tomorrow's.");
  const checks = checkTicker(slides, r, "2026-12-08");
  assert.equal(blocked(checks), false);
  assert.ok(checks.every((c) => c.ok), JSON.stringify(checks.filter((c) => !c.ok)));
  const cap = buildCaption(r, slides[2].text, "AI Futures");
  assert.match(cap, /Source: Polymarket \(https:\/\/polymarket\.com\/event\/x\), read Dec 8, 2026\./);
  assert.match(cap, /not a forecast/);
  assert.match(cap, /AI Futures: one number a day\.$/);
  assert.match(tickerText(slides), /^Slide 1\n72\.5%/);
});

test("the checks block a narrator, a push to trade, a changed figure, a missing source or disclaimer, and a stale reading", () => {
  const r = readingFor(market, marketPoints)!;
  const base = assembleTicker(r, { meaning: "Expectations for a launch before July may be firming.", follow: "" });
  const edit = (role: string, text: string) => base.map((s) => (s.role === role ? { ...s, text } : s));
  const failing = (slides: typeof base, today = "2026-12-08") => checkTicker(slides, r, today).filter((c) => !c.ok).map((c) => `${c.id}${c.block ? "!" : ""}`);
  assert.deepEqual(failing(edit("meaning", "We think a launch before July looks likely.")), ["voice!"]);
  assert.deepEqual(failing(edit("meaning", "At this price it could be worth buying before July.")), ["trade!"]);
  assert.deepEqual(failing(edit("follow", "Follow for tomorrow's number, and place your bets.")), ["trade!"]);
  assert.deepEqual(failing(edit("number", "80%\nMarket odds: Will lab A ship model X before July?")), ["figure!"]);
  assert.deepEqual(failing(edit("context", "Dec 1: 62%.")), ["source!", "odds!"]);
  assert.deepEqual(failing(edit("meaning", "")), ["empty-meaning!"]);
  assert.deepEqual(failing(edit("meaning", "x".repeat(461))), ["long-meaning!"]);
  assert.deepEqual(failing(edit("meaning", "word ".repeat(80))), [], "three or four sentences fit");
  // The caption is checked too when there is one: no narrator, no push to bet (a link doesn't count as "us").
  const cap = (c: string) => checkTicker(base, r, "2026-12-08", c).filter((x) => !x.ok).map((x) => `${x.id}${x.block ? "!" : ""}`);
  assert.deepEqual(cap("Traders moved toward a launch.\n\nSource: Polymarket (https://polymarket.com/us/x)."), []);
  assert.deepEqual(cap("We read this as momentum."), ["caption!"]);
  assert.deepEqual(cap("A good moment for betting on it."), ["caption-trade"], "a trading word in the caption is a warning, not a block");
  assert.deepEqual(cap("The advisory started the sell-off. In short, a short-term US reaction, and a stock buyback."), [], "reporting words and US aren't advice or a narrator");
  assert.deepEqual(failing(edit("meaning", "The sell-off in US chip stocks came first. The odds followed.")), []);
  assert.deepEqual(failing(edit("meaning", "Time to sell before July.")), ["trade!"]);
  assert.deepEqual(failing(edit("meaning", "It tells us little.")), ["voice!"]);
  assert.deepEqual(failing(base, "2026-12-13"), ["fresh!"]);
  assert.deepEqual(failing(base.slice(0, 3)), ["shape!"]);
  // Warnings don't block: a figure the reading doesn't contain, an outcome stated as settled.
  assert.deepEqual(failing(edit("meaning", "A launch before July will happen, with 40 labs watching.")), ["numbers", "certainty"]);
  assert.equal(blocked(checkTicker(edit("meaning", "A launch before July will happen."), r, "2026-12-08")), false);
  // The reading's own figures are fine in the written line.
  assert.deepEqual(failing(edit("meaning", "From 62% to 72.5% in 7 days: expectations may be firming.")), []);
});

test("the writer's answer is read as JSON with a meaning; anything else is refused", () => {
  assert.deepEqual(readTickerAnswer("Here you go:\n{\"meaning\":\"  It may   be firming. \",\"why\":[\"Rests on the 10.5-point move.\",7]}"), { meaning: "It may be firming.", caption: "", why: ["Rests on the 10.5-point move."], drew_on: [], sources: [] });
  assert.equal(readTickerAnswer("{\"meaning\":\"\"}"), null);
  assert.equal(readTickerAnswer("no json"), null);
});

// ---- The look: slide colors and layout from the film's Look & Feel direction ----
import { contrast, layoutFor, STUDIO_THEME, tickerTheme } from "../../lib/ticker/look";
import { fitSize, wrapLines } from "../../lib/ticker/render";

test("no direction, or one without a palette, keeps Studio's own colors", () => {
  assert.deepEqual(tickerTheme(null), STUDIO_THEME);
  const t = tickerTheme({ name: "Newsroom", intention: "An editorial, newspaper feel", notes: "", palette: [{ hex: "#112233" }] });
  assert.equal(t.bg, STUDIO_THEME.bg);
  assert.equal(t.layout, "editorial");
  assert.equal(t.from, "Newsroom");
  assert.match(t.how[0], /one color yet/);
});

test("unlabelled palette: strongest pair is ground and type, vivid cool is up, vivid warm is down", () => {
  const t = tickerTheme({ name: "Night desk", intention: "Bold and quiet", notes: "", palette: [{ hex: "#0A1020" }, { hex: "#F2EFE6" }, { hex: "#39C28A" }, { hex: "#E0553A" }, { hex: "#6B7280" }] });
  assert.deepEqual([t.bg, t.ink, t.up, t.down, t.layout, t.from], ["#0a1020", "#f2efe6", "#39c28a", "#e0553a", "poster", "Night desk"]);
  assert.ok(["#39c28a", "#e0553a"].includes(t.accent));
  assert.ok(contrast(t.ink, t.bg) >= 4.5 && contrast(t.soft, t.bg) >= 3);
  // The same palette with a light intention flips the ground.
  const light = tickerTheme({ name: "Paper", intention: "Light, like newsprint", notes: "", palette: [{ hex: "#0A1020" }, { hex: "#F2EFE6" }, { hex: "#1B7F5A" }, { hex: "#B5391F" }] });
  assert.deepEqual([light.bg, light.ink, light.layout], ["#f2efe6", "#0a1020", "editorial"]);
});

test("labels assign jobs; unreadable type falls back; a palette without warm or cool says so", () => {
  const t = tickerTheme({ name: "Labelled", intention: "", notes: "", palette: [{ hex: "#101010", label: "Text" }, { hex: "#FFD400", label: "Background yellow" }, { hex: "#0044FF", label: "going up" }, { hex: "#FF2200", label: "Down" }, { hex: "#7A00CC", label: "accent" }] });
  assert.deepEqual([t.bg, t.ink, t.up, t.down, t.accent], ["#ffd400", "#101010", "#0044ff", "#ff2200", "#7a00cc"]);
  const faint = tickerTheme({ name: "Faint", intention: "", notes: "", palette: [{ hex: "#777777" }, { hex: "#888888" }, { hex: "#999999" }] });
  assert.ok(contrast(faint.ink, faint.bg) >= 4.5, "type is readable even when the palette isn't");
  assert.ok(faint.how.some((h) => /Type: #(f4f3ee|141414)/.test(h)));
  assert.ok(faint.how.some((h) => /Up and down use the accent/.test(h)));
  assert.equal(faint.up, faint.accent);
  assert.equal(layoutFor("A bold poster"), "poster");
  assert.equal(layoutFor("Dense financial terminal"), "editorial");
  assert.equal(layoutFor("Bold, minimal", "editorial grid in the notes only"), "poster");
});

test("slide text wraps to a width and shrinks to fit a number of lines", () => {
  const measure = (s: string) => s.length * 10;
  assert.deepEqual(wrapLines(measure, "one two three four", 90), ["one two", "three", "four"]);
  assert.deepEqual(wrapLines(measure, "a\nb", 90), ["a", "b"]);
  assert.deepEqual(wrapLines(measure, "supercalifragilistic", 50), ["supercalifragilistic"]);
  const at = (size: number) => (s: string) => s.length * size * 0.5;
  assert.deepEqual(fitSize(at, "one two three four", 100, 2, [40, 20, 10]), { size: 20, lines: ["one two", "three four"] });
  assert.equal(fitSize(at, "one two three four", 20, 1, [40, 20]).lines.length, 1);
  // A single long word must shrink until it fits the width, not overflow it.
  assert.equal(fitSize(at, "24.5%", 60, 1, [40, 30, 20]).size, 20);
  // Lines allowed can depend on the size (a fixed height): nothing is cut off while a smaller size fits.
  assert.deepEqual(fitSize(at, "aa bb cc dd", 30, (size) => Math.floor(60 / size), [30, 20, 10]), { size: 10, lines: ["aa bb", "cc dd"] });
});

// ---- The look from one treatment slide, and the Knowledge Base as a tone reference ----
import { cleanSlideLook, slideLookInput, slidePalette } from "../../lib/ticker/look";
import { slideImageSource } from "../../lib/google/links";

test("a picked slide's colors become the look: the color covering the most is the ground", () => {
  // A mostly white slide with a navy title and an orange picture.
  const palette = slidePalette(["#F7F5F0", "#10203A", "#E8632C", "#f7f5f0", "nope"]);
  assert.deepEqual(palette, [{ hex: "#f7f5f0", label: "background" }, { hex: "#10203a" }, { hex: "#e8632c" }]);
  const look = cleanSlideLook({ file_id: "1JlPFVu300GPxys0UbWYc_gWV5UlH", slide: 4, slide_id: "g2f_0_12", palette });
  assert.ok(look);
  const t = tickerTheme(slideLookInput(look!));
  assert.deepEqual([t.bg, t.ink, t.from, t.layout], ["#f7f5f0", "#10203a", "Treatment slide 4", "poster"]);
  assert.equal(t.down, "#e8632c");
  assert.ok(contrast(t.ink, t.bg) >= 4.5);
  // A dark slide keeps a dark ground.
  const dark = tickerTheme(slideLookInput(cleanSlideLook({ file_id: "1JlPFVu300GPxys0UbWYc_gWV5UlH", slide: 2, palette: slidePalette(["#0b0f14", "#d9e2ec", "#3fb6a8"]) })!));
  assert.deepEqual([dark.bg, dark.ink, dark.up], ["#0b0f14", "#d9e2ec", "#3fb6a8"]);
});

test("a saved slide look is refused unless it names a deck, a slide and two colors", () => {
  const ok = { file_id: "1JlPFVu300GPxys0UbWYc_gWV5UlH", slide: 3, slide_id: "p7", palette: [{ hex: "#000000" }, { hex: "#FFFFFF", label: "x".repeat(60) }] };
  assert.deepEqual(cleanSlideLook(ok), { file_id: ok.file_id, slide: 3, slide_id: "p7", palette: [{ hex: "#000000" }, { hex: "#ffffff", label: "x".repeat(40) }] });
  assert.equal(cleanSlideLook({ ...ok, slide_id: "bad id!" })?.slide_id, null);
  for (const bad of [null, "x", { ...ok, file_id: "short" }, { ...ok, slide: 0 }, { ...ok, slide: 2.5 }, { ...ok, palette: [{ hex: "#000000" }] }, { ...ok, palette: [{ hex: "red" }, { hex: "#12345" }] }]) {
    assert.equal(cleanSlideLook(bad), null);
  }
});

test("a slide's picture is only fetched from Google", () => {
  const file = "1JlPFVu300GPxys0UbWYc_gWV5UlH";
  assert.equal(slideImageSource(file, "g2f_0_12", null), `https://docs.google.com/presentation/d/${file}/export/png?id=${file}&pageid=g2f_0_12`);
  assert.equal(slideImageSource(file, "", "https://lh7-us.googleusercontent.com/slidesz/abc=s800"), "https://lh7-us.googleusercontent.com/slidesz/abc=s800");
  for (const src of ["http://lh3.googleusercontent.com/x", "https://googleusercontent.com.evil.example/x", "https://evil.example/?u=lh3.googleusercontent.com", "https://user@lh3.googleusercontent.com/x", "https://lh3.googleusercontent.com:8443/x", "not a url"]) {
    assert.equal(slideImageSource(file, "p1", src), null, src);
  }
  assert.equal(slideImageSource("../etc", "p1", null), null);
  assert.equal(slideImageSource(file, "p1/../../x", null), null);
  assert.equal(slideImageSource(file, "", null), null);
});

import { refreshNote } from "../../lib/ticker/reading";
test("a refresh says what it read and how much changed", () => {
  assert.equal(refreshNote(17, 0, 6), "Read 17 numbers just now: 6 changed, 11 the same as the last read. Download counts update once a day; market odds move through the day.");
  assert.equal(refreshNote(3, 0, 3), "Read 3 numbers just now: all changed.");
  assert.match(refreshNote(4, 1, 0), /^Read 4 numbers just now: none changed since the last read\. .* 1 number couldn't be read \(see the board\)\.$/);
  assert.equal(refreshNote(1, 0, 1), "Read 1 number just now: it changed.");
  assert.equal(refreshNote(0, 2, 0), "None of the 2 numbers could be read (see the board).");
  assert.equal(refreshNote(0, 0, 0), "There is nothing on the board to read.");
});

// ---- What the writer reads besides the number: the World feed and the Knowledge Base ----
import { drewOn, passage, pickKnowledge, pickWorld, plain, seriesSubject } from "../../lib/ticker/context";
import { readSlideAnswer } from "../../lib/ticker/reading";
import type { Story } from "../../lib/knowledge/stories";

const story = (headline: string, latest: string, outlets = ["Reuters"], standing: Story["standing"] = "reported"): Story =>
  ({ key: headline, headline, reports: [], reactions: [], outlets, first: latest, latest, standing, corrected: false });

test("a number's own names pick the World reports about it; common words alone don't", () => {
  const sdk = seriesSubject({ label: "Daily downloads of Anthropic's Python SDK", meta: {} });
  assert.deepEqual(sdk, { names: ["anthropic"], words: ["anthropic", "python", "sdk"], phrase: false, query: "Anthropic" });
  assert.deepEqual(seriesSubject({ label: "Will Google have the best AI model at the end of December 2026?", meta: {} }).names, ["google"]);
  assert.deepEqual(seriesSubject({ label: "Will the average Ornn H100 rental price in January be above $2.50?", meta: {} }).names, ["ornn", "h100"]);
  assert.deepEqual(seriesSubject({ label: "Hacker News stories mentioning “AI agents” in the last 24 hours", meta: {} }), { names: [], words: ["ai", "agent"], phrase: true, query: '"AI agents"' });
  const stories = [
    story("Plugin maker announces a new SDK", "2026-12-08T12:00:00Z"),
    story("Anthropic signs a compute deal", "2026-12-08T09:00:00Z", ["Bloomberg"], "single"),
    story("Anthropic ships a new Python SDK with agent tools", "2026-12-07T10:00:00Z", ["The Verge", "TechCrunch"]),
    story("Anthropic opens a Tokyo office", "2026-10-01T09:00:00Z"),
    story("AI agents for biology", "2026-12-08T09:00:00Z"),
    story("An agent sold my house", "2026-12-08T09:00:00Z"),
  ];
  const picked = pickWorld(sdk, stories, "2026-12-09");
  assert.deepEqual(picked.map((p) => p.headline), ["Anthropic ships a new Python SDK with agent tools", "Anthropic signs a compute deal"]);
  assert.deepEqual(picked[0], { headline: "Anthropic ships a new Python SDK with agent tools", outlets: ["The Verge", "TechCrunch"], date: "2026-12-07", standing: "Reported by several outlets" });
  // A quoted phrase needs every word; a label whose names appear nowhere finds nothing.
  assert.deepEqual(pickWorld({ names: [], words: ["ai", "agent"], phrase: true, query: "" }, stories, "2026-12-09").map((p) => p.headline), ["AI agents for biology"]);
  assert.deepEqual(pickWorld(seriesSubject({ label: "AI lab announces Riemann Hypothesis solution in 2026?", meta: {} }), stories, "2026-12-09"), []);
  assert.deepEqual(pickWorld({ names: [], words: [], phrase: false, query: "" }, stories, "2026-12-09"), []);
});

test("Knowledge Base passages: the research that mentions the number first, cut around the mention", () => {
  const essay = `${"Opening remarks on many things. ".repeat(40)}Compute is power: whoever rents the GPUs decides who builds. ${"Closing thoughts follow here. ".repeat(40)}`;
  const items = [{ title: "Headline only", content: "short" }, { title: "Power essay", content: essay }, { title: "Notes", content: "plain words here ".repeat(30), director_note: "Keep it dry." }];
  const picked = pickKnowledge(items, ["gpu", "compute"], 2, 200);
  assert.deepEqual(picked.map((p) => p.title), ["Power essay", "Notes"]);
  assert.ok(picked[0].text.startsWith("Opening remarks") && /… …[^…]*Compute is power/.test(picked[0].text) && picked[0].text.length <= 204);
  assert.equal(plain("---\ntitle: X\n---\n# Heading\n\nSome **bold** text."), "Heading Some bold text.");
  assert.ok(picked[1].text.startsWith("Keep it dry. plain words here") && picked[1].text.endsWith("…"));
  assert.equal(passage("Short text.", ["x"]), "Short text.");
  assert.ok(passage("word ".repeat(400), ["absent"], 100).length <= 101);
});

test("only sources the writer was given count as drawn on", () => {
  const ctx = { world: [{ headline: "Anthropic signs a compute deal", outlets: ["Bloomberg"], date: "2026-12-08", standing: "One outlet so far" }], knowledge: [{ title: "Power essay", text: "…" }] };
  assert.deepEqual(drewOn(["World: Anthropic signs a compute deal", "power essay", "An invented report", 7], ctx), ["World: Anthropic signs a compute deal (Bloomberg, 2026-12-08)", "Knowledge Base: Power essay"]);
  assert.deepEqual(drewOn(null, ctx), []);
  assert.deepEqual(readTickerAnswer('{"meaning":"m","drew_on":["a", 3, " b "]}')?.drew_on, ["a", "b"]);
});

test("a rewritten slide keeps its lines where the slide is built in lines", () => {
  assert.deepEqual(readSlideAnswer('{"text":"71%\\n  Market odds:   X \\n\\nUp 9 points.","why":["w"]}', true), { text: "71%\nMarket odds: X\nUp 9 points.", why: ["w"], drew_on: [], sources: [] });
  assert.equal(readSlideAnswer('{"text":"One line\\nand another."}', false)?.text, "One line and another.");
  assert.equal(readSlideAnswer('{"text":"  "}', true), null);
  assert.equal(readSlideAnswer("nope", true), null);
});

import { searchedNotes } from "../../lib/ticker/context";
import { paragraphs } from "../../lib/ticker/reading";
test("a written caption keeps its paragraphs, and Studio's source lines always follow it", () => {
  assert.equal(readTickerAnswer('{"meaning":"m","caption":"One  line.\\n\\n\\nTwo.\\nThree."}')?.caption, "One line.\n\nTwo.\n\nThree.");
  assert.equal(paragraphs(7), "");
  const r = readingFor(market, marketPoints)!;
  const c = buildCaption(r, "First paragraph.\n\nSecond.", "PolyFutures", ["Lab A ships early (Reuters, 2026-12-07)"]);
  assert.match(c, /^First paragraph\.\n\nSecond\.\n\nSource: Polymarket/);
  assert.match(c, /Related reporting: Lab A ships early \(Reuters, 2026-12-07\)\.\n\nPolyFutures: one number a day\.$/);
  const long = buildCaption(r, "word ".repeat(700), "PolyFutures");
  assert.ok(long.length <= 2200 && /…\n\nSource: Polymarket/.test(long) && long.endsWith("PolyFutures: one number a day."), "a long analysis is cut, the source lines are not");
  assert.equal(readSlideAnswer('{"text":"A.\\n\\nB."}', "paragraphs")?.text, "A.\n\nB.");
});

test("news found by search: this week's, about the subject, not a repeat of the World feed", () => {
  const subject = seriesSubject({ label: "AI lab announces Riemann Hypothesis solution in 2026?", meta: {} });
  assert.equal(subject.query, "Riemann Hypothesis");
  const have = [{ headline: "Mathematicians doubt lab claim on Riemann Hypothesis proof", outlets: ["Nature"], date: "2026-12-07", standing: "One outlet so far" }];
  const found = searchedNotes([
    { title: "Mathematicians doubt lab claim on Riemann Hypothesis proof - Nature", published_at: "2026-12-07T10:00:00Z" },
    { title: "Riemann Hypothesis: why a machine proof would matter - Quanta Magazine", outlet: "Quanta Magazine", published_at: "2026-12-08T10:00:00Z" },
    { title: "Old Riemann Hypothesis explainer resurfaces - Blog", published_at: "2026-11-01T10:00:00Z" },
    { title: "A hypothesis about cheese - Food Weekly", published_at: "2026-12-08T10:00:00Z" },
    { title: "Riemann Hypothesis undated", published_at: null },
  ], have, subject, "2026-12-09");
  assert.deepEqual(found, [{ headline: "Riemann Hypothesis: why a machine proof would matter", outlets: ["Quanta Magazine"], date: "2026-12-08", standing: "One outlet so far", searched: true }]);
  assert.deepEqual(drewOn(["Riemann Hypothesis: why a machine proof would matter"], { world: found, knowledge: [] }), ["News: Riemann Hypothesis: why a machine proof would matter (Quanta Magazine, 2026-12-08)"]);
});

import { cleanSources, sourceLine } from "../../lib/ticker/reading";
test("sources are kept only when the search really returned them, and the caption lists them", () => {
  const found = [{ url: "https://www.reuters.com/markets/bitcoin-slides/", title: "Bitcoin slides to near three-year low" }, { url: "https://apnews.com/article/abc", title: "Quantum fears rattle crypto" }];
  const given = [{ headline: "Analysts split on a year-end rally", outlets: ["The Block"], date: "2026-12-08" }];
  const s = cleanSources([
    { url: "https://reuters.com/markets/bitcoin-slides", outlet: "Reuters", date: "2026-12-07", reported: "Bitcoin fell to   $40,952.89 before recovering to around $47,600.", bears: "The market's $40,000 line came close." },
    { url: "https://made-up.example/story", outlet: "Made Up", reported: "An invented thing." },
    { headline: "Analysts split on a year-end rally", reported: "Analysts were divided on a year-end rally.", bears: "" },
    { url: "https://apnews.com/article/abc", reported: "" },
    "nonsense",
  ], found, given);
  assert.deepEqual(s.map((x) => [x.outlet, x.url, x.date]), [["Reuters", "https://www.reuters.com/markets/bitcoin-slides/", "2026-12-07"], ["The Block", null, "2026-12-08"]]);
  assert.equal(s[0].reported, "Bitcoin fell to $40,952.89 before recovering to around $47,600.");
  assert.equal(sourceLine(s[0]), "Reuters, Dec 7: Bitcoin fell to $40,952.89 before recovering to around $47,600. The market's $40,000 line came close. reuters.com");
  assert.deepEqual(cleanSources(null, found, given), []);
  const r = readingFor(market, marketPoints)!;
  const c = buildCaption(r, "Analysis.", "PolyFutures", [], s);
  assert.match(c, /^Analysis\.\n\nSources\n- Polymarket \(https:[^)]+\), read [^\n]+\n- Reuters, Dec 7: [^\n]+ reuters\.com\n- The Block, Dec 8: Analysts were divided on a year-end rally\.\n\n/);
  assert.ok(c.endsWith("PolyFutures: one number a day."));
  // A figure a listed source reported is not flagged on slide 3; an unlisted one is.
  const slides = assembleTicker(r, { meaning: "Bitcoin fell to $40,952.89 over the weekend.", follow: "" });
  const loose = (src: typeof s) => checkTicker(slides, r, "2026-12-08", undefined, src).find((x) => x.id === "numbers")!.ok;
  assert.equal(loose(s), true);
  assert.equal(loose([]), false);
});

import { worldTopic } from "../../lib/ticker/world";
test("the World topic a number feeds is its subject as a person would type it", () => {
  const topic = (label: string) => worldTopic(seriesSubject({ label, meta: {} }));
  assert.equal(topic("AI lab announces Riemann Hypothesis solution in 2026?"), "Riemann Hypothesis");
  assert.equal(topic("Will Bitcoin dip to $40,000 by December 31, 2026?"), "Bitcoin");
  assert.equal(topic("Daily downloads of Anthropic's Python SDK"), "Anthropic");
  assert.equal(topic("Hacker News stories mentioning “AI agents” in the last 24 hours"), "AI agents");
  assert.equal(topic("daily downloads of something"), "", "a label that names nothing follows nothing");
});

import { MARKET_TAGS as TOPICS } from "../../lib/ticker/sources";
test("market topics: Polymarket's own tags, or a word to search where it has none", () => {
  for (const [slug, label] of [["sports", "Sports"], ["anthropic", "Anthropic"], ["compute", "Computing"], ["quantum", "Quantum"], ["search-fusion", "Fusion"]]) assert.ok(TOPICS.some(([x, l]) => x === slug && l === label), label);
  assert.ok(TOPICS.every(([slug]) => /^[a-z0-9-]{2,40}$/.test(slug)));
  assert.match(URLS.search("fusion"), /public-search\?q=fusion&/);
});

test("a caption makes room for its analysis before cutting it, and ends on a whole sentence", () => {
  const r = readingFor(market, marketPoints)!;
  const src = (n: number) => ({ outlet: `Outlet ${n}`, date: "2026-12-07", reported: "It reported something specific in a full sentence of ordinary length for a source line", bears: "And this is why that matters to the number in another sentence of similar length", url: `https://example${n}.com/a`, title: "t" });
  const sources = [src(1), src(2), src(3)];
  const short = buildCaption(r, "Short analysis.", "PolyFutures", [], sources);
  assert.ok(/why that matters/.test(short) && (short.match(/^- Outlet/gm) ?? []).length === 3);
  const sentence = "This sentence is part of the analysis and it is here to take up room. ";
  const medium = buildCaption(r, sentence.repeat(22).trim(), "PolyFutures", [], sources);
  assert.ok(medium.length <= 2200 && !/why that matters/.test(medium) && !medium.includes("…"), "the 'why it matters' sentences go first");
  assert.ok(medium.startsWith(sentence.repeat(22).trim()));
  const long = buildCaption(r, sentence.repeat(40).trim(), "PolyFutures", [], sources);
  assert.ok(long.length <= 2200 && /take up room\.\n\nSources\n/.test(long) && !long.includes("…"), "a long analysis ends on a whole sentence");
  assert.equal((long.match(/^- Outlet/gm) ?? []).length, 2);
});

// ---- Posting to Instagram (lib/instagram/publish.ts), against a pretend Graph API ----
import { igAccount, IgError, igErrorText, igPublishCarousel } from "../../lib/instagram/publish";

type Call = { host: string; path: string; method: string; params: Record<string, string>; auth: string };
function graph(answer: (c: Call) => { status?: number; body: unknown } | "drop") {
  const calls: Call[] = [];
  const f = (async (input: URL | RequestInfo, init?: RequestInit) => {
    const u = new URL(String(input));
    const params = Object.fromEntries(init?.method === "POST" ? new URLSearchParams(init.body as URLSearchParams) : u.searchParams);
    const c: Call = { host: u.host, path: u.pathname.replace(/^\/v[\d.]+\//, ""), method: init?.method ?? "GET", params, auth: new Headers(init?.headers).get("authorization") ?? "" };
    calls.push(c);
    const a = answer(c);
    if (a === "drop") throw new TypeError("fetch failed");
    return new Response(JSON.stringify(a.body), { status: a.status ?? 200 });
  }) as typeof fetch;
  return { f, calls };
}
const IMAGES = [1, 2, 3, 4].map((n) => ({ url: `https://studio.example/api/ticker-slide/tok/${n}.jpg`, alt: `Slide ${n}` }));
const happy = (c: Call): { status?: number; body: unknown } => {
  if (c.method === "POST" && c.path === "178/media") return { body: { id: c.params.media_type === "CAROUSEL" ? "car" : `child${c.params.image_url.slice(-5, -4)}` } };
  if (c.method === "POST" && c.path === "178/media_publish") return { body: { id: "media1" } };
  if (c.params.fields === "status_code") return { body: { status_code: "FINISHED" } };
  if (c.params.fields === "permalink") return { body: { permalink: "https://www.instagram.com/p/abc/" } };
  return { body: { username: "polyfutures" } };
};

test("a carousel: four image containers, one carousel with the caption, then publish", async () => {
  const { f, calls } = graph(happy);
  const out = await igPublishCarousel({ accountId: "178", host: "graph.facebook.com", images: IMAGES, caption: "The caption" }, { fetch: f, token: "T".repeat(40), pause: 0 });
  assert.deepEqual(out, { mediaId: "media1", permalink: "https://www.instagram.com/p/abc/" });
  const posts = calls.filter((c) => c.method === "POST");
  assert.equal(posts.length, 6);
  assert.deepEqual(posts.slice(0, 4).map((c) => [c.params.image_url, c.params.is_carousel_item, c.params.alt_text]), IMAGES.map((i) => [i.url, "true", i.alt]));
  assert.deepEqual([posts[4].params.media_type, posts[4].params.children, posts[4].params.caption], ["CAROUSEL", "child1,child2,child3,child4", "The caption"]);
  assert.equal(posts[5].params.creation_id, "car");
  assert.ok(calls.every((c) => c.auth === `Bearer ${"T".repeat(40)}` && !JSON.stringify(c.params).includes("TTTT")), "the token rides in the header only");
});

test("alt text refused: the image is sent again without it", async () => {
  const { f, calls } = graph((c) => (c.params.alt_text ? { status: 400, body: { error: { message: "Unsupported parameter alt_text", code: 100 } } } : happy(c)));
  const out = await igPublishCarousel({ accountId: "178", host: "graph.instagram.com", images: IMAGES, caption: "c" }, { fetch: f, token: "T".repeat(40), pause: 0 });
  assert.equal(out.mediaId, "media1");
  assert.equal(calls.filter((c) => c.method === "POST" && c.params.image_url).length, 8);
});

test("Instagram's own refusal is passed on, and nothing is published", async () => {
  const { f, calls } = graph((c) => (c.params.media_type === "CAROUSEL" ? { status: 400, body: { error: { message: "raw", error_user_title: "Caption too long", error_user_msg: "Shorten it.", code: 2207010 } } } : happy(c)));
  await assert.rejects(igPublishCarousel({ accountId: "178", host: "graph.facebook.com", images: IMAGES, caption: "c" }, { fetch: f, token: "T".repeat(40), pause: 0 }),
    (e: unknown) => e instanceof IgError && !e.unsure && e.message === "Caption too long: Shorten it.");
  assert.ok(!calls.some((c) => c.path.endsWith("media_publish")));
});

test("an image Instagram can't use stops the post", async () => {
  const { f } = graph((c) => (c.params.fields === "status_code" ? { body: { status_code: "ERROR" } } : happy(c)));
  await assert.rejects(igPublishCarousel({ accountId: "178", host: "graph.facebook.com", images: IMAGES, caption: "c" }, { fetch: f, token: "T".repeat(40), pause: 0 }), /couldn't use one of the slide images/);
});

test("no answer to the publish call: unsure, unless the container says it went out", async () => {
  const lost = graph((c) => (c.path.endsWith("media_publish") ? "drop" : happy(c)));
  await assert.rejects(igPublishCarousel({ accountId: "178", host: "graph.facebook.com", images: IMAGES, caption: "c" }, { fetch: lost.f, token: "T".repeat(40), pause: 0 }), (e: unknown) => e instanceof IgError && e.unsure);
  let sent = false;
  const went = graph((c) => { if (c.path.endsWith("media_publish")) { sent = true; return "drop"; } return sent && c.path === "car" ? { body: { status_code: "PUBLISHED" } } : happy(c); });
  assert.deepEqual(await igPublishCarousel({ accountId: "178", host: "graph.facebook.com", images: IMAGES, caption: "c" }, { fetch: went.f, token: "T".repeat(40), pause: 0 }), { mediaId: "", permalink: null });
});

test("a carousel is refused before any call when it can't be valid", async () => {
  const { f, calls } = graph(happy);
  await assert.rejects(igPublishCarousel({ accountId: "178", host: "graph.facebook.com", images: IMAGES.slice(0, 1), caption: "c" }, { fetch: f, token: "T".repeat(40) }), /between 2 and 10/);
  await assert.rejects(igPublishCarousel({ accountId: "178", host: "graph.facebook.com", images: IMAGES, caption: "x".repeat(2201) }, { fetch: f, token: "T".repeat(40) }), /2,200/);
  await assert.rejects(igPublishCarousel({ accountId: "178", host: "graph.facebook.com", images: IMAGES, caption: "c" }, { fetch: f, token: "" }), /no Instagram access token/);
  assert.equal(calls.length, 0);
});

test("the account is looked up on each host until one answers", async () => {
  const { f, calls } = graph((c) => (c.host === "graph.facebook.com" ? { status: 400, body: { error: { message: "Invalid OAuth access token - Cannot parse access token", code: 190 } } } : happy(c)));
  assert.deepEqual(await igAccount("178", { fetch: f, token: "T".repeat(40), hosts: ["graph.facebook.com", "graph.instagram.com"] }), { host: "graph.instagram.com", username: "polyfutures" });
  assert.deepEqual(calls.map((c) => c.host), ["graph.facebook.com", "graph.instagram.com"]);
  const none = graph(() => ({ status: 400, body: { error: { message: "Invalid OAuth access token", code: 190 } } }));
  await assert.rejects(igAccount("178", { fetch: none.f, token: "T".repeat(40) }), /didn't accept the access token/);
});

test("Meta's errors read plainly", () => {
  assert.equal(igErrorText({ error: { message: "  Media   ID is not available ", code: 9007 } }, 400).message, "Media ID is not available");
  assert.equal(igErrorText(null, 502).message, "Instagram answered with an error (502).");
});

// ---- A film's own market categories ----
import { marketTopics, topicTag, MARKET_TAGS as BUILT_IN } from "../../lib/ticker/sources";

test("a category becomes a Polymarket search, and the menu never repeats", () => {
  assert.equal(topicTag("Robotics"), "search-robotics");
  assert.equal(topicTag("  Space  Travel! "), "search-space-travel");
  assert.equal(topicTag("x"), null);
  assert.equal(topicTag("!!"), null);
  const menu = marketTopics(["Robotics", "sports", "Fusion", "robotics"]);
  assert.equal(menu.length, BUILT_IN.length + 1);
  assert.deepEqual(menu.at(-1), { tag: "search-robotics", label: "Robotics", own: true });
});

import { findMarkets } from "../../lib/ticker/refresh";
import { FetchError } from "../../lib/knowledge/fetch";
test("a topic whose open markets are too big to read (NBA) asks for fewer events instead of failing", async () => {
  const ev = { title: "Lakers vs. Celtics", slug: "nba-lal-bos", markets: [{ slug: "lal-bos", question: "Lakers vs. Celtics", outcomes: '["Yes","No"]', outcomePrices: '["0.55","0.45"]', clobTokenIds: '["1","2"]', volume: "1000" }] };
  const asked: string[] = [];
  const get = async (url: string, maxBytes?: number) => {
    asked.push(url);
    assert.ok((maxBytes ?? 0) > 4_000_000, "finding markets may read more than a single reading");
    if (/limit(_per_type)?=25/.test(url)) throw new FetchError("The page is too large to read.", 200, "too_large");
    return url.includes("public-search") ? { events: [ev] } : [ev];
  };
  await findMarkets("search-nba", get);
  assert.equal(asked.length, 2);
  assert.match(asked[1], /public-search\?q=nba&limit_per_type=8&/);
  asked.length = 0;
  await findMarkets("sports", get);
  assert.match(asked[1], /tag_slug=sports&.*limit=8/);
  const never = async () => { throw new FetchError("The page is too large to read.", 200, "too_large"); };
  await assert.rejects(findMarkets("sports", never), /too large/);
  await assert.rejects(findMarkets("sports", async () => { throw new Error("The source answered 500."); }), /500/);
});

// ---- Kalshi (shapes from the live public API, 2026-12-11, trimmed) ----
import { kalshiTopic, parseKalshiEvents, parseKalshiHistory, pickKalshiSeries, readKalshiMarket } from "../../lib/ticker/sources";
import { findKalshiMarkets } from "../../lib/ticker/refresh";
const K_MARKET = {
  ticker: "KXELONMARS-99", event_ticker: "KXELONMARS-99", market_type: "binary", status: "active", title: "Will Elon Musk visit Mars before Aug 1, 2099?",
  yes_sub_title: "Mars", no_sub_title: "Mars", yes_bid_dollars: "0.1100", yes_ask_dollars: "0.1200", last_price_dollars: "0.1100",
  volume_fp: "128658.21", volume_24h_fp: "1.00", close_time: "2099-08-01T04:59:00Z",
};
const K_EVENT = { event_ticker: "KXELONMARS-99", series_ticker: "KXELONMARS", title: "Will Elon Musk visit Mars in his lifetime?", sub_title: "Before 2099", category: "Science and Technology", markets: [K_MARKET] };
const K_GAME = {
  event_ticker: "KXNBAGAME-26DEC11LALBOS", series_ticker: "KXNBAGAME", title: "Los Angeles L at Boston Winner?",
  markets: ["LAL", "BOS"].map((t, i) => ({ ...K_MARKET, ticker: `KXNBAGAME-26DEC11LALBOS-${t}`, event_ticker: "KXNBAGAME-26DEC11LALBOS", title: "Los Angeles L at Boston Winner?",
    yes_sub_title: t === "LAL" ? "Los Angeles L" : "Boston", yes_bid_dollars: i ? "0.6100" : "0.3800", yes_ask_dollars: i ? "0.6200" : "0.3900", volume_fp: i ? "900.00" : "1200.00" })),
};

test("a Kalshi market: the bid/ask middle as a percentage, ticker, series, contracts, end", () => {
  const m = readKalshiMarket(K_MARKET, K_EVENT)!;
  assert.equal(m.source, "kalshi");
  assert.equal(m.slug, "KXELONMARS-99");
  assert.equal(m.value, 11.5);
  assert.equal(m.token, "KXELONMARS");
  assert.equal(m.question, "Will Elon Musk visit Mars before Aug 1, 2099?");
  assert.equal(m.event, "Will Elon Musk visit Mars in his lifetime?");
  assert.equal(m.contracts, 128658.21);
  assert.equal(m.volume, null, "Kalshi counts contracts, not dollars");
  assert.equal(m.ends, "2099-08-01T04:59:00.000Z");
  assert.equal(m.closed, false);
  // A wide spread falls back to the last trade; a non-binary or unpriced market isn't read.
  assert.equal(readKalshiMarket({ ...K_MARKET, yes_bid_dollars: "0.0100", yes_ask_dollars: "0.9900", last_price_dollars: "0.4000" }, K_EVENT)!.value, 40);
  assert.equal(readKalshiMarket({ ...K_MARKET, market_type: "scalar" }, K_EVENT), null);
  assert.equal(readKalshiMarket({ ...K_MARKET, yes_bid_dollars: null, yes_ask_dollars: null, last_price_dollars: "0.0000" }, K_EVENT), null);
  assert.equal(readKalshiMarket({ ...K_MARKET, status: "closed" }, K_EVENT)!.closed, true);
  // In an event with several markets, the Yes side says which one.
  const games = parseKalshiEvents([K_GAME]);
  assert.deepEqual(games.map((g) => g.question), ["Los Angeles L at Boston Winner? (Los Angeles L)", "Los Angeles L at Boston Winner? (Boston)"]);
  assert.deepEqual(games.map((g) => g.value), [38.5, 61.5]);
});

test("Kalshi candidates follow the same limits as Polymarket's", () => {
  const war = { ...K_EVENT, event_ticker: "KXWAR-1", title: "Will a war start?", markets: [{ ...K_MARKET, ticker: "KXWAR-1", title: "Will a war start?" }] };
  const sure = { ...K_EVENT, event_ticker: "KXSURE-1", markets: [{ ...K_MARKET, ticker: "KXSURE-1", yes_bid_dollars: "0.9800", yes_ask_dollars: "0.9900" }] };
  assert.deepEqual(parseKalshiEvents([K_EVENT, war, sure, K_EVENT]).map((m) => m.slug), ["KXELONMARS-99"]);
  assert.deepEqual(parseKalshiEvents(null), []);
});

test("Kalshi daily candles: the day's close, else the bid/ask middle", () => {
  const h = parseKalshiHistory({ candlesticks: [
    { end_period_ts: 1795564800, price: { close_dollars: "0.4200" }, yes_bid: { close_dollars: "0.4100" }, yes_ask: { close_dollars: "0.4300" } },
    { end_period_ts: 1795651200, price: { close_dollars: null }, yes_bid: { close_dollars: "0.5000" }, yes_ask: { close_dollars: "0.5200" } },
    { end_period_ts: "x", price: { close_dollars: "0.5" } },
  ] });
  assert.deepEqual(h, [{ day: "2026-11-24", value: 42 }, { day: "2026-11-25", value: 51 }]);
  assert.deepEqual(parseKalshiHistory({}), []);
});

test("Kalshi references: a ticker or a kalshi.com link, never a path", () => {
  assert.equal(cleanRef("kalshi", "https://kalshi.com/markets/kxelonmars/will-elon-musk-visit-mars/kxelonmars-99"), "KXELONMARS-99");
  assert.equal(cleanRef("kalshi", "kxnbagame-26dec11lalbos-lal"), "KXNBAGAME-26DEC11LALBOS-LAL");
  assert.equal(cleanRef("kalshi", "../../admin"), null);
  assert.equal(pageFor("kalshi", "KXELONMARS-99", "KXELONMARS"), "https://kalshi.com/markets/kxelonmars");
  assert.equal(ADAPTERS.kalshi.kind, "market");
  assert.match(URLS.kalshiHistory("KXELONMARS", "KXELONMARS-99", 1, 2), /\/series\/KXELONMARS\/markets\/KXELONMARS-99\/candlesticks\?start_ts=1&end_ts=2&period_interval=1440$/);
});

test("Kalshi topics: a category (narrowed by tag or word), or a word across every series", () => {
  for (const [tag] of TOPICS) assert.ok(kalshiTopic(tag), `${tag} has a Kalshi lookup`);
  assert.deepEqual(kalshiTopic("search-robotics"), { words: ["robotics"] });
  const series = { series: [
    { ticker: "KXAIMODEL", title: "Top AI model", tags: ["AI"], volume_fp: "500.00" },
    { ticker: "KXSPACEX", title: "SpaceX launches", tags: ["Space"], volume_fp: "9000.00" },
    { ticker: "KXOPENAIIPO", title: "OpenAI IPO", tags: [], volume_fp: "800.00" },
    { ticker: "KXCHAIR", title: "Fed chair", tags: ["AI"], volume_fp: "100.00" },
    { ticker: "KXWARS", title: "War in 2027", tags: ["AI"], volume_fp: "99999.00" },
  ] };
  assert.deepEqual(pickKalshiSeries(series, kalshiTopic("ai")!), ["KXOPENAIIPO", "KXAIMODEL", "KXCHAIR"], "by tag or word, busiest first, never off-limits");
  assert.deepEqual(pickKalshiSeries(series, kalshiTopic("tech")!), ["KXSPACEX", "KXOPENAIIPO", "KXAIMODEL", "KXCHAIR"]);
  assert.deepEqual(pickKalshiSeries(series, { words: ["chair"] }), ["KXCHAIR"], "whole words only");
  assert.deepEqual(pickKalshiSeries(series, { words: ["ai"] }).includes("KXCHAIR"), true, "matches the tag, not 'chair'");
});

test("finding Kalshi markets: series first, then their open events; one series failing loses only itself", async () => {
  const asked: string[] = [];
  const get = async (url: string) => {
    asked.push(url);
    if (url.includes("/series?")) return { series: [{ ticker: "KXNBAGAME", title: "NBA game", tags: ["Basketball"], volume_fp: "10" }, { ticker: "KXBROKEN", title: "Broken", tags: [], volume_fp: "5" }] };
    if (url.includes("KXBROKEN")) throw new Error("The source answered 500.");
    return { events: [K_GAME], cursor: "" };
  };
  const ms = await findKalshiMarkets("sports", get);
  assert.match(asked[0], /\/series\?include_volume=true&category=Sports$/);
  assert.match(asked[1], /events\?series_ticker=KXNBAGAME&status=open&with_nested_markets=true/);
  assert.equal(ms.length, 2);
  assert.ok(ms.every((m) => m.source === "kalshi"));
  await assert.rejects(findKalshiMarkets("sports", async (u: string) => { if (u.includes("/series?")) return { series: [{ ticker: "KXA", title: "A" }] }; throw new Error("The source answered 503."); }), /503/);
  assert.deepEqual(await findKalshiMarkets("../x", get), []);
});
