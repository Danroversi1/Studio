// Conversation posts: speakers alternate (fixed by code), the opener attributes the news and
// is honest about its standing, unreported outlets are blocked, lengths bounded.
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupStories } from "../../lib/knowledge/stories";
import { blocked, bundleOf } from "../../lib/posts/carousel";
import { assembleTurns, checkConversation, conversationText, DEFAULT_CTA, readConversationAnswer, sourceNote } from "../../lib/posts/conversation";

const T = "2026-12-04T10:00:00Z";
const item = (id: string, title: string, outlet: string) => ({ id, title: `${title} - ${outlet}`, url: null, outlet, published_at: T, retrieved_at: T });
const one = bundleOf(groupStories([item("a", "Jensen Huang lost his security clearance", "Politico")])[0]);
const J = { id: "j", name: "Johnny" }, M = { id: "m", name: "Marie" };
const good = ["Did you see Politico on Huang's clearance?", "I saw a single-source story and a lot of people already deciding what it means.",
  "You'd say that. Clearance is a proxy for trust, and trust is the thing we never priced into compute governance.", "Never priced? We priced it. We just priced it as export paperwork.",
  "Then the paperwork failed.", "Or the people did. Which is worse for you?"];
test("speakers alternate and a good draft passes", () => {
  const t = assembleTurns(good, J, M);
  assert.deepEqual(t.map((x) => x.name), ["Johnny", "Marie", "Johnny", "Marie", "Johnny", "Marie"]);
  assert.deepEqual(t.map((x) => x.role), ["news", "reply", "reply", "reply", "reply", "reply"]);
  const c = checkConversation(t, one, ["Politico", "Reuters"]);
  assert.equal(blocked(c), false, JSON.stringify(c.filter((x) => !x.ok)));
  assert.equal(c.filter((x) => !x.ok).length, 0, JSON.stringify(c.filter((x) => !x.ok)));
});

test("the source note and CTA live outside the dialogue", () => {
  const t = assembleTurns(good, J, M);
  assert.match(sourceNote(one), /^Source: Politico, first reported Dec 4, 2026\. One outlet so far; not confirmed elsewhere\.$/);
  const text = conversationText(t, { source_note: sourceNote(one), cta: DEFAULT_CTA });
  assert.match(text, /^Johnny: Did you see/);
  assert.match(text, /\n—\nSource: Politico.*\nFollow for more conversations about the news\.$/s);
});

test("blocks: overstating a one-outlet story, promotion, unreported outlets, long turns", () => {
  const sure = assembleTurns(["It's official: Huang lost his clearance.", ...good.slice(1)], J, M);
  assert.equal(checkConversation(sure, one, ["Politico"]).find((c) => c.id === "standing")!.ok, false);
  const promo = assembleTurns([...good.slice(0, 5), "Follow us for more."], J, M);
  assert.equal(blocked(checkConversation(promo, one, ["Politico"])), true);
  const reuters = assembleTurns([good[0], "Reuters says otherwise.", ...good.slice(2)], J, M);
  assert.equal(blocked(checkConversation(reuters, one, ["Politico", "Reuters"])), true);
  const long = assembleTurns([good[0], "x".repeat(400), ...good.slice(2)], J, M);
  assert.equal(blocked(checkConversation(long, one, ["Politico"])), true);
});

test("warns on dead dialogue: agreement, repeated caveats, tidy summary, flat rhythm", () => {
  const dead = assembleTurns([
    "Politico reports Huang lost his clearance, if true.", "Exactly, and it's unconfirmed, so careful.", "You're right, only one outlet so far.",
    "Great point, it's reportedly serious.", "Absolutely, allegedly it matters.", "Ultimately, it shows trust matters.",
  ], J, M);
  const c = checkConversation(dead, one, ["Politico"]);
  for (const id of ["agreement", "caveats", "summary"]) assert.equal(c.find((x) => x.id === id)!.ok, false, id);
  assert.equal(blocked(c), false, "these are warnings");
  const flat = assembleTurns(Array(6).fill("This sentence is exactly forty characters"), J, M);
  assert.equal(checkConversation(flat, one, ["Politico"]).find((x) => x.id === "rhythm")!.ok, false);
});

test("reads the writer's turns, aims and temperature", () => {
  const r = readConversationAnswer(JSON.stringify({ aims: { A: "get her to admit it", B: "change the subject" }, temperature: "turn 5 goes cold", turns: good, why: [] }));
  assert.equal(r?.turns.length, 6);
  assert.deepEqual(r?.aims, { a: "get her to admit it", b: "change the subject" });
  assert.equal(readConversationAnswer(JSON.stringify({ turns: good.slice(0, 5) })), null);
});
