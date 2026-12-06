import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFeed } from "../../lib/knowledge/feed";
import { groupStories, headlineOf, sameness, soundsUnconfirmed, splitOutlet, standingOf, storyWords, type StoryInput } from "../../lib/knowledge/stories";

const at = (h: number) => new Date(Date.UTC(2026, 11, 1, h)).toISOString();
const item = (id: string, title: string, hour: number, extra: Partial<StoryInput> = {}): StoryInput =>
  ({ id, title, url: `https://news.example/${id}`, published_at: at(hour), retrieved_at: at(hour + 1), ...extra });

test("Google News items keep their outlet (the feed's <source>)", () => {
  const f = parseFeed(`<rss version="2.0"><channel><title>q</title><link>https://news.google.com/</link>
<item><title>Lab says model broke a cipher - The Daily Wire Service</title><link>https://news.google.com/rss/articles/abc</link><guid>abc</guid>
<pubDate>Tue, 01 Dec 2026 09:00:00 GMT</pubDate><source url="https://dws.example">The Daily Wire Service</source></item>
<item><title>No source here</title><link>https://x.example/1</link><guid>g2</guid></item></channel></rss>`)!;
  assert.equal(f.items[0].outlet, "The Daily Wire Service");
  assert.equal(f.items[0].published_at, "2026-12-01T09:00:00.000Z");
  assert.equal(f.items[1].outlet, null);
});

test("headline and outlet are separated; the stored outlet wins", () => {
  assert.deepEqual(splitOutlet("Chip rules tighten - Reuters"), { headline: "Chip rules tighten", outlet: "Reuters" });
  assert.deepEqual(splitOutlet("A headline with no ending"), { headline: "A headline with no ending", outlet: null });
  assert.deepEqual(headlineOf({ title: "Rates hold - what next? - Financial Post", outlet: "Financial Post" }), { headline: "Rates hold - what next?", outlet: "Financial Post" });
  assert.deepEqual(headlineOf({ title: "Rates hold", outlet: "Financial Post" }), { headline: "Rates hold", outlet: "Financial Post" });
});

test("meaningful words: small words dropped, plurals folded, short names kept", () => {
  assert.deepEqual(storyWords("The EU's new AI rules are reported today"), ["eu", "ai", "rule"]);
  assert.equal(sameness(["a", "b"], ["a", "b"]), 0, "fewer than three shared words is never the same story");
});

test("reports of one event group together; a different event stays apart", () => {
  const s = groupStories([
    item("a1", "Lab claims its model cracked internet encryption - Wire One", 9),
    item("a2", "Model cracked internet encryption, lab claims - Paper Two", 12),
    item("a3", "Encryption cracked by lab model, experts doubt claims - Site Three", 30),
    item("b1", "City council approves new bike lanes downtown - Local Gazette", 10),
  ]);
  assert.equal(s.length, 2);
  const enc = s.find((x) => x.reports.length === 3)!;
  assert.deepEqual(enc.outlets, ["Wire One", "Paper Two", "Site Three"]);
  assert.equal(enc.key, "a1", "named by its earliest report");
  assert.equal(enc.headline, "Lab claims its model cracked internet encryption");
  assert.equal(enc.first, at(9));
  assert.equal(enc.reports[0].outlet, "Wire One");
});

test("the same words a week apart are a different story", () => {
  const s = groupStories([item("x1", "Storm closes mountain pass highway - A", 0), item("x2", "Storm closes mountain pass highway - B", 24 * 7)]);
  assert.equal(s.length, 2);
});

test("grouping doesn't depend on the order items arrive in", () => {
  const items = [
    item("a1", "Lab claims its model cracked internet encryption - Wire One", 9),
    item("b1", "City council approves new bike lanes downtown - Local Gazette", 10),
    item("a2", "Model cracked internet encryption, lab claims - Paper Two", 12),
  ];
  assert.deepEqual(groupStories(items), groupStories([...items].reverse()));
});

test("standing: never 'confirmed' unless she checked it", () => {
  assert.ok(soundsUnconfirmed("Rumors suggest two labs broke encryption"));
  assert.ok(soundsUnconfirmed("Lab reportedly near a breakthrough"));
  assert.ok(!soundsUnconfirmed("AI could reshape the economy"), "a forecast is not a rumor");
  const two = [{ headline: "Fab opens in Ohio", outlet: "A" }, { headline: "Ohio fab opens", outlet: "B" }];
  assert.equal(standingOf(two, []), "reported");
  assert.equal(standingOf([two[0]], []), "single");
  assert.equal(standingOf([two[0], { headline: "Fab opens in Ohio", outlet: "a" }], []), "single", "one outlet twice is still one outlet");
  assert.equal(standingOf([{ headline: "Rumors suggest fab will open", outlet: "A" }, { headline: "Fab reportedly opening", outlet: "B" }], []), "rumor");
  assert.equal(standingOf(two, ["unverified", "checked"]), "confirmed");
  assert.equal(standingOf(two, ["checked", "disputed"]), "disputed");
});

test("discussions are reactions, never sources", () => {
  const s = groupStories([
    item("n1", "Lab claims its model cracked internet encryption - Wire One", 9),
    item("h1", "Lab claims its model cracked internet encryption", 11, { reaction: true }),
    item("h2", "Show HN: my weekend keyboard project", 11, { reaction: true }),
  ]);
  assert.equal(s.length, 1, "a discussion about nothing in the news isn't a story");
  assert.deepEqual(s[0].outlets, ["Wire One"]);
  assert.equal(s[0].reactions.length, 1);
  assert.equal(s[0].standing, "single");
});

test("her corrections win: merged reports stay together, a split-off report stands alone", () => {
  const merged = groupStories([
    item("m1", "Central bank holds rates steady - A", 9, { story_key: "merge:00000000-0000-0000-0000-000000000001" }),
    item("m2", "Mortgage costs unchanged after surprise decision - B", 10, { story_key: "merge:00000000-0000-0000-0000-000000000001" }),
  ]);
  assert.equal(merged.length, 1);
  assert.ok(merged[0].corrected);
  const split = groupStories([
    item("s1", "Lab claims its model cracked internet encryption - Wire One", 9),
    item("s2", "Model cracked internet encryption, lab claims - Paper Two", 12, { story_key: "solo:00000000-0000-0000-0000-000000000002" }),
    item("s3", "Lab model cracked internet encryption, claims say - Site Three", 13),
  ]);
  assert.equal(split.length, 2);
  assert.deepEqual(split.find((x) => x.reports.length === 2)!.outlets, ["Wire One", "Site Three"]);
});
