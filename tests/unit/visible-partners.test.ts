import assert from "node:assert/strict";
import { test } from "node:test";
import { PARTNERS, PARTNER_IDS, systemPrompt } from "../../lib/agents/partners";
import { PARTNER_NAV, hiddenPartners, visiblePartners } from "../../lib/agents/visible-partners";

test("only the Storybuilder is offered; the others are hidden, not removed", () => {
  assert.deepEqual(visiblePartners().map((p) => p.id), ["story"]);
  assert.deepEqual(hiddenPartners().map((p) => p.id), ["world", "dialogue", "shots", "design"]);
  assert.deepEqual(PARTNER_NAV.map((p) => p.id).sort(), [...PARTNER_IDS].sort());
  for (const p of PARTNER_NAV) assert.equal(p.name, PARTNERS[p.id].name);
});

test("the Storybuilder knows which chats are hidden", () => {
  assert.match(systemPrompt("story"), /currently hidden in STUDIO: World Builder, Dialogue partner, Shot Builder, Design partner/);
  assert.doesNotMatch(systemPrompt("design"), /currently hidden in STUDIO/);
});
