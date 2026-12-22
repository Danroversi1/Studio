import assert from "node:assert/strict";
import test from "node:test";
import { voiceContext, voicedReading } from "../../lib/characters/voiced-reading";
import type { Entry } from "../../lib/characters/concerns";

type Request = Parameters<typeof voiceContext>[0];
const selected: Request["selected"] = {
  source: "entry",
  interpretation: "stock opener",
  partner: "other",
  expectation: "hold back",
  view: "view",
  viewDay: 2,
};
const entry: Entry = {
  id: "entry",
  root_id: "entry",
  seq: 1,
  day: 1,
  kind: "Fear",
  action: "open",
  title: "Can we rely on Sol's record?",
  settle_when: "A second copy confirms the time.",
  note: "secret note",
  event_id: null,
  event_title: null,
  event_day: null,
  intensity: 70,
  fade: 0,
  stake_id: "stake",
  use_in_room: false,
  withdrawn_at: null,
  withdrawal_reason: null,
};
const value: Request["beats"][number] = {
  id: "value",
  day: 1,
  kind: "Commitment",
  body: "Preserve the first copy.",
  details: { weight: 1, need: "secret need" },
  parent_id: null,
  withdrawn_at: null,
};
const view = {
  id: "view",
  speaker: "one",
  partner: "other",
  day: 2,
  trust: 35,
  respect: 80,
  resentment: 30,
  affection: 60,
};
const request: Request = {
  target: { project: "p", character: "one" },
  day: 3,
  name: "Lee",
  selected,
  profile: { voice: "Precise, short sentences." },
  view,
  desk: {
    day: 3,
    entries: [entry],
    events: [],
    stakes: [],
    perspectives: {
      drafts: [selected],
      partners: [
        { id: "other", name: "Sol" },
        { id: "stranger", name: "secret stranger" },
      ],
      rows: [],
    },
  },
  beats: [
    value,
    { ...value, id: "side", details: { weight: 99 }, body: "Give credit." },
    {
      ...value,
      kind: "Stake",
      id: "stake",
      parent_id: "value",
      body: "The proof is lost.",
      details: { weight: -70 },
    },
    {
      ...value,
      kind: "Transformation",
      parent_id: "value",
      id: "revise",
      day: 2,
      body: "Keep two copies.",
      details: { private: "secret motive", weight: 2 },
    },
    { ...value, id: "retired", withdrawn_at: "yesterday", body: "secret withdrawal" },
    { ...value, id: "future", day: 4, body: "secret future" },
    { ...value, id: "aud", kind: "Audience", body: "secret audience" },
  ],
};
const answer = {
  interpretation: "Two copies. I want to see both.",
  source: 1,
  prediction: "ask for help",
};
test("A private thought uses only the current voice, active values and the speaker's own view", () => {
  const profile = { ...request.profile, knows: "secret", conceals: "secret", relationships: "secret" };
  const a = voiceContext({ ...request, profile })!;
  assert.deepEqual(a.input.sources, [
    { kind: "Commitment", linked: true, day: 2, number: 1, wording: "Keep two copies." },
    { kind: "Commitment", linked: false, day: 1, number: 2, wording: "Give credit." },
  ]);
  assert.equal(a.input.voice, profile.voice);
  assert.equal(a.input.relationship?.person, "Sol");
  assert.equal(a.input.stake?.desirability, -70);
  assert.doesNotMatch(JSON.stringify(a.input), /secret|first copy|stock opener|hold back/i);
  const revision = voicedReading(answer, a);
  assert.equal(revision.citation.wording, "Keep two copies.");
  assert.equal(revision.expectation, "ask for help");
  assert.equal(voiceContext(request)?.stamp, a.stamp);
  for (const diff of [
    { profile: { voice: "Elaborate and serene." } },
    { beats: [value] },
    { view: { ...view, trust: 18 } },
    { target: { ...request.target, project: "another" } },
  ])
    assert.notEqual(voiceContext({ ...request, ...diff })?.stamp, a.stamp);
});
test("An approved line can supply style when the profile is quiet. No grounding means no request", () => {
  const line: Request["beats"][number] = { ...value, kind: "Expression", body: "I want the original." };
  assert.equal(voiceContext({ ...request, profile: {} }), null);
  assert.equal(
    voiceContext({
      ...request,
      beats: [line],
      desk: { ...request.desk, entries: [{ ...entry, settle_when: " " }] },
    }),
    null,
  );
  assert.equal(voiceContext({ ...request, profile: {}, beats: [value, { ...line, day: 4 }] }), null);
  assert.deepEqual(voiceContext({ ...request, profile: {}, beats: [value, line] })?.input.expressions, [
    line.body,
  ]);
});
test("Without a commitment the citation names the linked future or the open settlement condition", () => {
  const stake = request.beats.find((b) => b.kind === "Stake")!;
  const linked = voiceContext({ ...request, beats: [stake] })!;
  assert.equal(linked.input.sources.length, 1);
  const citation = voicedReading(answer, linked).citation;
  assert.equal(citation.kind, "Linked stake");
  assert.equal(citation.wording, stake.body);
  for (const unavailable of [
    { ...stake, id: "unrelated" },
    { ...stake, withdrawn_at: "now" },
    { ...stake, day: 4 },
  ]) {
    const plain = voiceContext({ ...request, beats: [unavailable] })!;
    assert.equal(plain.input.stake, null);
    assert.notEqual(plain.stamp, linked.stamp);
    assert.deepEqual(voicedReading(answer, plain).citation, {
      number: 1,
      kind: "Settlement condition",
      day: entry.day,
      wording: entry.settle_when,
      linked: false,
    });
    assert.throws(() => voicedReading({ ...answer, source: 2 }, plain));
    assert.throws(() => voicedReading({ ...answer, commitment: 1 }, plain));
  }
});
test("A stale source, an edited draft or a reversed relationship is rejected", () => {
  for (const change of [
    { day: 2 },
    { view: null },
    { view: { ...view, speaker: "other", partner: "one" } },
    { view: { ...view, id: "newer" } },
    { selected: { ...selected, interpretation: "substitute" } },
    { desk: { ...request.desk, entries: [{ ...entry, withdrawn_at: "yesterday" }] } },
  ])
    assert.throws(() => voiceContext({ ...request, ...change }), /Stale/);
});
test("The model must cite a supplied source, honor prediction scope and return exactly the requested fields", () => {
  const context = voiceContext(request)!;
  for (const change of [
    { source: 0 },
    { source: "1" },
    { source: 3 },
    { interpretation: " " },
    { interpretation: "x".repeat(501) },
    { interpretation: "https://example.invalid" },
    { prediction: "private thoughts" },
    { partner: "other" },
  ])
    assert.throws(() => voicedReading({ ...answer, ...change }, context));
  const solo = { ...selected, partner: null, expectation: null, view: null, viewDay: null };
  const self = voiceContext({
    ...request,
    selected: solo,
    desk: { ...request.desk, perspectives: { ...request.desk.perspectives!, drafts: [solo] } },
  })!;
  assert.equal(self.input.relationship, null);
  assert.throws(() => voicedReading(answer, self));
  assert.equal(voicedReading({ ...answer, prediction: "unsure" }, self).expectation, null);
});
