// Character posts: slides 1–3 come from the reports, wire copies count once, the standing is
// on slide 1, outlets that didn't report the story are caught, lengths are bounded.
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupStories } from "../../lib/knowledge/stories";
import { assemble, blocked, bundleOf, carouselText, checkCarousel, headlineFits, readWriterAnswer, type Slide } from "../../lib/posts/carousel";

const T = "2026-12-04T10:00:00Z";
const item = (id: string, title: string, outlet: string, hours = 0) => ({
  id, title: `${title} - ${outlet}`, url: `https://x/${id}`, outlet, published_at: new Date(Date.parse(T) + hours * 3_600_000).toISOString(), retrieved_at: T,
});
const wire = "Storm closes schools across New York City on Thursday";
const stories = groupStories([
  item("a", wire, "AP News", 0), item("b", wire, "WTOP", 1), item("c", wire, "KSAT", 2),
  item("d", "New York City schools close Thursday as storm hits", "The New York Times", 3),
]);
const b = bundleOf(stories[0]);
const W = { headline: null, consequences: "If schools stay shut, families could scramble for childcare.", follow: "Follow me for the stories that matter to kids like us." };

test("one wire story carried by several outlets is one source", () => {
  assert.equal(stories.length, 1);
  assert.equal(b.sources.length, 2);
  assert.deepEqual(b.sources[0].outlets, ["AP News", "WTOP", "KSAT"]);
  assert.equal(b.outlets.length, 4);
});

test("slides 1–3 are built from the reports", () => {
  const s = assemble(b, W);
  assert.deepEqual(s.map((x) => x.role), ["headline", "sources", "reports", "consequences", "follow"]);
  assert.match(s[1].text, /^Reported by 2 independent sources/);
  assert.match(s[1].text, /AP News, WTOP, KSAT \(the same report\)/);
  assert.match(s[2].text, /“Storm closes schools across New York City on Thursday” \(AP News\)/);
  const checks = checkCarousel(s, b, ["AP News", "WTOP", "KSAT", "The New York Times", "Reuters"]);
  assert.equal(blocked(checks), false, JSON.stringify(checks.filter((c) => !c.ok)));
});

test("a rewritten headline may only use the reports' words", () => {
  assert.equal(headlineFits(b, "Storm closes New York City schools"), true);
  assert.equal(headlineFits(b, "Mayor blames climate as storm closes schools forever"), false);
  assert.match(assemble(b, { ...W, headline: "Mayor blames climate as storm closes schools forever" })[0].text, /^Storm closes schools across/);
});

test("an outlet that didn't report it blocks approval", () => {
  const s = assemble(b, { ...W, consequences: "Reuters says this could last a week." });
  const c = checkCarousel(s, b, ["AP News", "Reuters"]);
  assert.equal(blocked(c), true);
  assert.match(c.find((x) => x.id === "outlets")!.message, /Reuters/);
});

test("slide 1 carries an unconfirmed or single-outlet standing", () => {
  const one = bundleOf(groupStories([item("z", "Reportedly a new park is coming to Queens", "Patch")])[0]);
  const s = assemble(one, W);
  assert.match(s[0].text, /Unconfirmed: a rumor or allegation/);
  const edited: Slide[] = s.map((x) => (x.role === "headline" ? { ...x, text: "A new park is coming to Queens" } : x));
  assert.equal(blocked(checkCarousel(edited, one, ["Patch"])), true, "removing the standing blocks");
});

test("length limits, new numbers are warnings, text export", () => {
  const long = assemble(b, { ...W, consequences: "x".repeat(500) });
  assert.equal(blocked(checkCarousel(long, b, [])), true);
  const nums = checkCarousel(assemble(b, { ...W, consequences: "This could cost 40,000 families a day of school." }), b, []);
  assert.equal(nums.find((c) => c.id === "numbers")!.ok, false);
  assert.equal(nums.find((c) => c.id === "numbers")!.block, false);
  assert.match(carouselText(assemble(b, W)), /^Slide 1\n.*\n\nSlide 2\n/s);
});

test("reads the writer's JSON, even wrapped", () => {
  assert.deepEqual(readWriterAnswer('Here: {"consequences":"a","follow":"b"}'), { headline: null, consequences: "a", follow: "b", why: undefined });
  assert.equal(readWriterAnswer('{"consequences":"a"}'), null);
});

test("a character's description includes her longer notes, not just the summary", async () => {
  const { characterDescription } = await import("../../lib/characters/describe");
  const d = characterDescription({ summary: "A researcher in crisis.", notes: "Led an AI alignment research group.\r\nQuietly funny." });
  assert.match(d, /A researcher in crisis\.\n\nLed an AI alignment research group\.\nQuietly funny\./);
  assert.equal(characterDescription({ summary: "x", notes: "x" }), "x");
  assert.equal(characterDescription({ notes: "y".repeat(5000) }).length, 3000);
});

test("related World stories share subjects; their outlets and figures may be mentioned", async () => {
  const { relatedStories, cleanWhy } = await import("../../lib/posts/correlate");
  const all = groupStories([
    item("a", "Jensen Huang lost his security clearance", "Politico"),
    item("b", "Nvidia chief Jensen Huang questioned over 40 chip exports", "Reuters", 200),
    item("c", "Storm closes schools across New York City", "AP News", 400),
  ]);
  const main = all.find((s) => s.headline.startsWith("Jensen Huang lost"))!;
  const rel = relatedStories(main, all);
  assert.deepEqual(rel.map((r) => r.outlets[0]), ["Reuters"]);
  const bb = { ...bundleOf(main), related: rel };
  const s = assemble(bb, { headline: null, consequences: "After the Reuters report on 40 chip exports, this could matter more.", follow: "Follow along." });
  const c = checkCarousel(s, bb, ["Politico", "Reuters", "AP News"]);
  assert.equal(blocked(c), false);
  assert.equal(c.find((x) => x.id === "numbers")!.ok, true);
  assert.equal(blocked(checkCarousel(assemble(bb, { headline: null, consequences: "AP News says so.", follow: "x" }), bb, ["Politico", "Reuters", "AP News"])), true);
  assert.deepEqual(cleanWhy(["  Expertise:  alignment  ", 3, ""]), ["Expertise: alignment"]);
});
