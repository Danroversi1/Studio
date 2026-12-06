// Conversation posts: speakers alternate (fixed by code), the opener attributes the news and
// is honest about its standing, unreported outlets are blocked, lengths bounded.
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupStories } from "../../lib/knowledge/stories";
import { blocked, bundleOf } from "../../lib/posts/carousel";
import { assembleTurns, checkConversation, conversationText, readConversationAnswer } from "../../lib/posts/conversation";

const T = "2026-12-04T10:00:00Z";
const item = (id: string, title: string, outlet: string) => ({ id, title: `${title} - ${outlet}`, url: null, outlet, published_at: T, retrieved_at: T });
const one = bundleOf(groupStories([item("a", "Jensen Huang lost his security clearance", "Politico")])[0]);
const J = { id: "j", name: "Johnny" }, M = { id: "m", name: "Marie" };
const good = ["Politico says Jensen Huang lost his clearance. Only one outlet has it so far.", "That's a big if.", "In my field, access is everything.", "So what changes?", "Maybe who sits in the room.", "Follow us for the next turn."];

test("speakers alternate and the checks pass on a good draft", () => {
  const t = assembleTurns(good, J, M);
  assert.deepEqual(t.map((x) => x.name), ["Johnny", "Marie", "Johnny", "Marie", "Johnny", "Marie"]);
  assert.deepEqual(t.map((x) => x.role), ["news", "reply", "reply", "reply", "reply", "cta"]);
  assert.equal(blocked(checkConversation(t, one, ["Politico", "Reuters"])), false);
  assert.match(conversationText(t), /^Johnny: Politico says/);
});

test("the opener must attribute the news and flag a one-outlet story", () => {
  const noSource = assembleTurns(["Jensen Huang lost his clearance. Only one outlet has it.", ...good.slice(1)], J, M);
  assert.equal(checkConversation(noSource, one, ["Politico"]).find((c) => c.id === "attribution")!.ok, false);
  const certain = assembleTurns(["Politico says Jensen Huang lost his clearance.", ...good.slice(1)], J, M);
  const c = checkConversation(certain, one, ["Politico"]);
  assert.equal(c.find((x) => x.id === "standing")!.ok, false);
  assert.equal(blocked(c), true);
});

test("an unreported outlet anywhere blocks; long turns block", () => {
  const t = assembleTurns([good[0], "Reuters says otherwise.", ...good.slice(2)], J, M);
  assert.equal(blocked(checkConversation(t, one, ["Politico", "Reuters"])), true);
  const long = assembleTurns([good[0], "x".repeat(400), ...good.slice(2)], J, M);
  assert.equal(blocked(checkConversation(long, one, ["Politico"])), true);
});

test("reads the writer's six turns", () => {
  assert.equal(readConversationAnswer(JSON.stringify({ turns: good, why: [] }))?.turns.length, 6);
  assert.equal(readConversationAnswer(JSON.stringify({ turns: good.slice(0, 5) })), null);
  assert.equal(readConversationAnswer(JSON.stringify({ turns: good.map((text) => ({ text })) }))?.turns[0], good[0]);
});
