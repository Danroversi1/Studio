import test from "node:test";
import assert from "node:assert/strict";
import { storyChoices } from "../../lib/rehearsal/choices";
import { run } from "../../lib/rehearsal/engine";
import type { Actor, Seed } from "../../lib/rehearsal/types";
import { boardNumber, findings, references, writerPacket } from "../../lib/rehearsal/writer-packet";
import { SHOT_LIST_INSTRUCTIONS } from "../../lib/storyboard/shot-list";

function actor(name: string, partner?: string): Actor {
  return {
    id: name, name, role: "supporting", stress: 0, happiness: 0, restStress: 0, restHappiness: 0,
    rate: 25, threshold: 60, scored: false, views: partner ? [{ partner, trust: 70 }] : [],
    concerns: [{ id: name, title: "Resolve " + name + "’s question", kind: partner ? "Aspiration" : "Fear",
      test: "Find a witness", intensity: 80, fade: 0, commitment: "Private authoring detail" }],
  };
}

test("A director’s path includes that pair’s choices, changes of expectation and follow-ups only", () => {
  const actors = [actor("Max", "Lee"), actor("Lee"), actor("Other", "Lee")];
  const seed: Seed = { day: 4, actors, anchor: null, today: "2026-12-19", exposures: [], regions: [] };
  const result = run(seed);
  const path = storyChoices(result, actors).shortlist.find((p) => p.scene?.left === "Max" || p.scene?.right === "Max")!;
  const before = structuredClone(result);
  const value = findings({ seed, run: result, backfill: true, sources: "both", plans: [], learning: true }, path);
  assert.ok(value.includes(path.question));
  assert.match(value, /Day 5/);
  assert.match(value, /private perspective · stress/);
  assert.match(value, /Next expectation/);
  assert.match(value, /Hindsight/);
  assert.doesNotMatch(value, /Other|Private authoring detail/);
  assert.deepEqual(result, before);
});

test("A solo choice has no invented encounter", () => {
  const seed: Seed = { day: 1, actors: [{ ...actor("Ben"), rate: 100, restStress: 70 }],
    anchor: null, today: "2026-12-19", exposures: [], regions: [] };
  const result = run(seed);
  const value = findings({ seed, run: result, backfill: true, sources: "none", plans: [], learning: false },
    storyChoices(result, seed.actors).shortlist[0]);
  assert.match(value, /Crossed a breaking point/);
  assert.doesNotMatch(value, /Hindsight|Next expectation/);
});

test("Opening script examples end at the next episode. Boards use the right sequence and omit internal IDs", () => {
  const ref = { number: 4, approved: false, body: "# EPISODE 01 — A\nFirst\n# Episode 2 — B\nSecond\n# EPISODE 03 — C\nThird\n# EPISODE 04 — Later\nSpoiler" };
  const boards = [1, 2, 3].map((n) => ({ id: "uuid-" + n, title: "Episode 0" + n + " — Story", brief: "Run " + n }));
  const frames = boards.map((b) => ({ sequence_id: b.id, state: "proposal",
    content: { shotNumber: "A01", durationS: 3, action: "Wait", dialogue: "Why?", cameraNotes: "Close" } }));
  const refs = references(null, ref, ["It is late."], boards, frames);
  assert.equal(refs.next, 5);
  assert.deepEqual(refs.warnings, []);
  assert.match(refs.text, /First[\s\S]+Second[\s\S]+Third/);
  assert.match(refs.text, /unapproved draft/);
  assert.match(refs.text, /It is late/);
  assert.match(refs.text, /Run 3\nA01 · proposal · 3 s · Close · Wait · Why/);
  assert.doesNotMatch(refs.text, /Spoiler|uuid/);
  assert.equal(boardNumber("Episode 31 — Future"), 0);
  assert.equal(boardNumber("Episode 03A — Alternate"), 0);
});

test("No path or bad episode number yields no packet. Missing sources are disclosed and direction stays separate", () => {
  const refs = references(null, null, [], [], []);
  assert.equal(writerPacket("", refs, 4, "Turn", "Silent"), "");
  assert.equal(writerPacket("Selected", refs, 2.5, "Turn", "Silent"), "");
  const packet = writerPacket("Selected", refs, 4, "Turn", "Silent");
  assert.match(packet, /# EPISODE 04/);
  assert.ok(packet.includes(SHOT_LIST_INSTRUCTIONS));
  assert.match(packet, /Director’s direction\nTurn/);
  assert.match(packet, /Continuity to preserve\nSilent/);
  assert.match(packet, /Episode 03 has no board/);
});

test("In-run learning follows only the selected letter and the actual observer", () => {
  const actors = [actor("Max"), actor("Lee")];
  const seed: Seed = { actors, day: 1, today: "2026-12-19", anchor: null, exposures: [], regions: [], relationshipLearning: true };
  const result = run(seed);
  const reader = result.steps.find((s) => s.day === 2 && s.actor === "Lee")!;
  reader.inbox = [{ request: "letter", sender: "Max", sent: 1, text: "Review this case.", question: "Will Lee stop?" }];
  const later = result.steps.find((s) => s.day === 4 && s.actor === "Max")!;
  later.viewChanges = [{ day: 4, partner: "Lee", request: "letter", kind: "waiting", why: "Still waiting.",
    view: { trust: 45, respect: null, waiting: 1, prompt: 0, late: 0, pressure: 0 } }];
  later.observations = [{ id: "unseen", actor: "Lee", request: "letter", actionDay: 1, day: 4, kind: "checked", text: "Hidden receipt" }];
  later.feedback = [{ from: "Lee", request: "different", sent: 3, text: "Other private response" }];
  const path = storyChoices(result, actors).shortlist.find((p) => p.question === "Will Lee stop?")!;
  const text = findings({ seed, run: result, sources: "both", plans: [], learning: false, backfill: false }, path);
  assert.match(text, /Direct lab learning off · exchange memory on/);
  assert.match(text, /Day 2 · Lee only · Review this case/);
  assert.match(text, /Day 4 · Max only · View of Lee · Still waiting. Trust 45 · respect unknown/);
  assert.doesNotMatch(text, /Hidden receipt|Other private response/);
});
