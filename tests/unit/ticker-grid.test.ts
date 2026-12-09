// The grid workshop: reading Instagram's own posts, and the order of the profile grid.
import { test } from "node:test";
import assert from "node:assert/strict";
import { igRecentMedia, mediaFromGraph } from "../../lib/instagram/media";
import { gridItems, movePlan, orderPlan } from "../../lib/ticker/grid";

const GRAPH = {
  data: [
    { id: "m1", media_type: "CAROUSEL_ALBUM", caption: "Bitcoin", permalink: "https://www.instagram.com/p/AAA/", timestamp: "2026-12-08T10:00:00+0000", media_url: "https://cdn/1a.jpg",
      children: { data: [{ id: "c1", media_type: "IMAGE", media_url: "https://cdn/1a.jpg" }, { id: "c2", media_type: "IMAGE", media_url: "https://cdn/1b.jpg" }] } },
    { id: "m2", media_type: "VIDEO", permalink: "https://www.instagram.com/reel/BBB/", timestamp: "2026-12-09T10:00:00+0000", media_url: "https://cdn/v.mp4", thumbnail_url: "https://cdn/v.jpg" },
    { id: "m3", media_type: "IMAGE", timestamp: "2026-12-01T10:00:00+0000", media_url: "http://insecure/x.jpg" },
    { media_type: "IMAGE" },
  ],
};

test("Instagram's answer becomes posts, newest first, with every slide of a carousel", () => {
  const out = mediaFromGraph(GRAPH);
  assert.deepEqual(out.map((m) => m.id), ["m2", "m1", "m3"]);
  assert.deepEqual(out[0], { id: "m2", kind: "video", caption: "", permalink: "https://www.instagram.com/reel/BBB/", timestamp: "2026-12-09T10:00:00+0000", images: ["https://cdn/v.jpg"] });
  assert.deepEqual(out[1].images, ["https://cdn/1a.jpg", "https://cdn/1b.jpg"]);
  assert.equal(out[1].kind, "carousel");
  assert.deepEqual(out[2].images, [], "only https addresses are shown");
  assert.deepEqual(mediaFromGraph(null), []);
  assert.deepEqual(mediaFromGraph({ data: "x" }), []);
});

test("reading the account asks for its recent media on the host that answers, with the token in the header only", async () => {
  const calls: { url: URL; auth: string | null }[] = [];
  const f = (async (input: URL, init?: RequestInit) => {
    const url = new URL(input);
    calls.push({ url, auth: new Headers(init?.headers).get("authorization") });
    if (url.pathname.endsWith("/178") && url.host === "graph.facebook.com") return new Response(JSON.stringify({ error: { message: "nope" } }), { status: 400 });
    if (url.pathname.endsWith("/178")) return new Response(JSON.stringify({ id: "178", username: "polyfutures" }));
    return new Response(JSON.stringify(GRAPH));
  }) as typeof fetch;
  const out = await igRecentMedia("178", { fetch: f, token: "T".repeat(40), hosts: ["graph.facebook.com", "graph.instagram.com"], limit: 500 });
  assert.equal(out.length, 3);
  const last = calls[calls.length - 1];
  assert.equal(last.url.host, "graph.instagram.com");
  assert.match(last.url.pathname, /\/178\/media$/);
  assert.equal(last.url.searchParams.get("limit"), "50");
  assert.match(last.url.searchParams.get("fields") ?? "", /children\{/);
  assert.ok(calls.every((c) => !c.url.search.includes("TTTT") && c.auth === `Bearer ${"T".repeat(40)}`));
});

test("a planned order keeps placed posts and puts new ones first", () => {
  assert.deepEqual(orderPlan(["a", "b", "c"], []), ["a", "b", "c"]);
  assert.deepEqual(orderPlan(["a", "b", "c"], ["c", "a", "gone", "a"]), ["b", "c", "a"]);
  assert.deepEqual(movePlan(["a", "b", "c"], "c", 0), ["c", "a", "b"]);
  assert.deepEqual(movePlan(["a", "b", "c"], "a", 9), ["b", "c", "a"]);
  assert.deepEqual(movePlan(["a", "b"], "x", 0), ["a", "b"]);
});

const POSTS = [
  { id: "p1", status: "approved" as const, created_at: "2026-12-01T00:00:00Z" },
  { id: "p2", status: "draft" as const, created_at: "2026-12-05T00:00:00Z" },
  { id: "p3", status: "approved" as const, created_at: "2026-12-04T00:00:00Z" },
  { id: "p4", status: "rejected" as const, created_at: "2026-12-06T00:00:00Z" },
  { id: "p5", status: "approved" as const, created_at: "2026-11-30T00:00:00Z" },
];
const PUBLISHED = { p5: { status: "posted", media_id: "m1", permalink: "https://www.instagram.com/p/AAA/", posted_at: "2026-12-08T10:00:00Z" } };

test("the grid puts planned posts above what is live, and matches Studio's posts to Instagram's copies", () => {
  const g = gridItems({ posts: POSTS, published: PUBLISHED, media: mediaFromGraph(GRAPH), plan: [], showSetAside: false });
  assert.deepEqual(g.plan, ["p3", "p1", "p2"], "approved first, then drafts; newest first; set-aside left out");
  assert.deepEqual(g.live.map((i) => i.key), ["ig:m2", "ig:m1", "ig:m3"]);
  const m1 = g.live[1];
  assert.ok(m1.source === "instagram" && m1.postId === "p5");
  assert.ok(g.live[0].source === "instagram" && g.live[0].postId === null);

  const withAside = gridItems({ posts: POSTS, published: PUBLISHED, media: null, plan: ["p2", "p1"], showSetAside: true });
  assert.deepEqual(withAside.plan, ["p3", "p4", "p2", "p1"]);
  assert.deepEqual(withAside.live, [{ key: "post:p5", source: "studio", postId: "p5", live: true }], "without Instagram's list, Studio's posted ones stand in");
});

test("a post matched by its link alone is not planned again", () => {
  const g = gridItems({ posts: POSTS, published: { p3: { status: "failed", permalink: null, posted_at: null }, p1: { status: "posted", media_id: null, permalink: "https://www.instagram.com/p/AAA?igsh=1", posted_at: null } }, media: mediaFromGraph(GRAPH), plan: [], showSetAside: false });
  assert.ok(!g.plan.includes("p1"));
  assert.ok(g.live.some((i) => i.source === "instagram" && i.postId === "p1"));
});
