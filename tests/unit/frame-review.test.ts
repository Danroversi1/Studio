import assert from "node:assert/strict";
import test from "node:test";
import {
  behaviorOptions, checkFrame, frameCast, pairingProblem, sourceProblem, suggestFrame,
  type FrameInput, type FramePerson,
} from "../../lib/characters/frame-review";
import { behaviors } from "../../lib/rehearsal/frames";
import type { ConcernEntry, RuleVersion } from "../../lib/characters/rule-review";

const id = (n: number) => "aaaaaaaa-aaaa-aaaa-aaaa-" + String(n).padStart(12,"0");
const project = id(1);
const member = { id: id(2), name: "Sol", metadata: { cast_role: "protagonist" } };
const profile = { project_id: project, entity_id: member.id, version: 2, expertise: " Marine  navigation. ", relationships: "Long friendship." };
const review: RuleVersion = {
  project_id: project, character_id: member.id, revision: 3, day: 1, profile_version: 2, status: "approved",
  rules: ["Stays ashore.", "Talk through the test.", "Protect shared time.", "Checks the tide.", "Asks for proof."],
  knowledge: { knows: "Only my secret.", suspects: " ", misbeliefs: "", conceals: "", unknown: "" }, moves: {},
};
const concern: ConcernEntry = {
  id: id(3), root_id: id(3), character_id: member.id, project_id: project,
  title: "Check the chart.", kind: "Aspiration", settle_when: "The log agrees.", intensity: 50, fade: 10,
  seq: 1, action: "open", day: 1, use_in_room: false, withdrawn_at: null,
};
const hub: FramePerson = frameCast(project, 2, [member], [profile], [review], [concern])[0];
const peer: FramePerson = { ...hub, id: id(4), name: "Ash", rules: ["Challenge the result.", ...review.rules.slice(1)],
  concerns: [{ ...hub.concerns[0], id: id(5) }] };
const partner = { ...hub, id: id(6), name: "Kai", rules: ["Pursue a deadline.", ...review.rules.slice(1)],
  concerns: [{ ...hub.concerns[0], id: id(7) }] };
const morning = suggestFrame(project, "research", 0, hub, peer, id(5))!;
const evening = suggestFrame(project, "home", 0, hub, partner, id(7))!;

test("Only current approved rules for this film’s tracked cast survive a day change and a later draft", () => {
  const cast = frameCast(project, 3, [member], [profile], [
    review, { ...review, revision: 4, status: "draft", rules: ["Unapproved"] },
    { ...review, revision: 5, project_id: id(99), rules: ["Elsewhere"] },
  ], [concern, { ...concern, id: id(8), root_id: id(8), character_id: peer.id },
    { ...concern, id: id(9), root_id: id(9), intensity: 20 }]);
  assert.deepEqual(cast, [hub]);
  assert.equal(hub.work, "Marine navigation.");
  assert.equal(hub.concerns.length, 1);
  const paused = { ...review, moves: { [concern.id]: "pause" } } as RuleVersion;
  const held = (day: number) => frameCast(project, day, [member], [profile], [paused], [concern])[0].concerns[0].held;
  assert.equal(held(1), true);
  assert.equal(held(2), false);
  assert.deepEqual(frameCast(project, 2, [member], [profile], [{ ...review, status: "draft" }], []), []);
  assert.deepEqual(frameCast(project, 2, [member], [profile], [review, { ...review, revision: 4, profile_version: 3 }], []), []);
  assert.deepEqual(frameCast(project, 2, [{ ...member, metadata: { cast_role: "featured" } }], [profile], [review], []), []);
  assert.deepEqual(frameCast(project, 2, [member], [{ ...profile, project_id: id(8) }], [review], []), []);
});

test("Suggestions point to each person’s own rule. Guessing knowledge from character prose is forbidden", () => {
  assert.deepEqual(morning, suggestFrame(project, "research", 0, hub, peer, id(5)));
  assert.deepEqual(morning.policy.hub, { behavior: "explain", knowledge: "unknown", rule: 2, outlook: "open" });
  assert.equal(morning.policy.other.behavior, "challenge");
  assert.equal(evening.policy.other.behavior, "pursue");
  assert.equal(evening.policy.hub.behavior, "protect");
  assert.ok(morning.facts.hubReading.includes(peer.name));
  assert.ok(morning.facts.otherReading.includes(hub.name));
  assert.equal(JSON.stringify(morning).includes("Only my secret."), false);
  assert.equal(suggestFrame(project, "home", 0, hub, hub, id(3)), null);
  assert.equal(suggestFrame(project, "research", 0, hub, peer, id(3)), null);
});

test("Review and rehearsal allow the same closed behaviors. A draft must exist to approve", () => {
  for (const frame of [morning, evening]) {
    assert.equal(checkFrame(frame), null);
    assert.ok(checkFrame({ ...frame, approve: true }));
    assert.equal(checkFrame({ ...frame, revision: 1, approve: true }), null);
    for (const role of ["hub","other"] as const)
      assert.deepEqual(Object.keys(behaviorOptions[frame.kind][role]), behaviors[frame.kind][role]);
  }
  for (const change of [{ rule: 0 },{ rule: 8 },{ rule: 1.1 },{ outlook: "angry" },{ knowledge: "guessed" },
    { behavior: "press" },{ behavior: "share" },{ behavior: "defer" },{ behavior: "constructor" },{ note: "private" }]) {
    const side = { ...morning.policy.hub, ...change };
    assert.ok(checkFrame({ ...morning, policy: { ...morning.policy, hub: side } } as FrameInput));
  }
  for (const update of [{ hubReading: " " }, { exchange: "x".repeat(501) }, { private: "notes" }])
    assert.ok(checkFrame({ ...morning, facts: { ...morning.facts, ...update } }));
  assert.ok(checkFrame({ ...morning, other_id: hub.id }));
  assert.ok(checkFrame({ ...morning, concern_id: "no concern" }));
});

test("Current sources require the exact approval, partner’s active concern and a supported knowledge field", () => {
  const people = [hub,peer,partner];
  assert.equal(sourceProblem(morning, people), null);
  assert.ok(sourceProblem(morning, [hub]));
  assert.ok(sourceProblem(morning, [hub, { ...peer, revision: 9 }]));
  assert.ok(sourceProblem(morning, [hub, { ...peer, concerns: [] }]));
  assert.ok(sourceProblem({ ...morning, concern_id: id(3) }, people));
  const withSide = (rule: number, knowledge: "knows" | "suspects") => ({
    ...morning, policy: { ...morning.policy, hub: { ...morning.policy.hub, rule, knowledge } },
  });
  assert.ok(sourceProblem(withSide(7, "knows"), people));
  assert.ok(sourceProblem(withSide(2, "suspects"), people));
  assert.equal(sourceProblem(withSide(2, "knows"), people), null);
  assert.equal(pairingProblem(morning, evening), null);
  assert.ok(pairingProblem(morning, { ...evening, hub_id: id(8) }));
  assert.ok(pairingProblem(morning, { ...evening, other_id: peer.id }));
});
