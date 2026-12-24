import assert from "node:assert/strict";
import test from "node:test";
import { checkedDraft, draftReadings } from "../../lib/characters/perspective-drafts";
import type { Entry } from "../../lib/characters/concerns";
import type { Perspective, PerspectiveDesk } from "../../lib/characters/perspectives";

const target = { project: "film", character: "a" };
const root: Entry = {
  id: "opening",
  root_id: "opening",
  day: 1,
  seq: 1,
  action: "open",
  kind: "Fear",
  intensity: 60,
  title: "Can I rely on Bea?",
  settle_when: "An independent team verifies the result unmonitored.",
  note: "[news:private] Read https://example.invalid/never-share",
  event_id: null,
  event_day: null,
  event_title: null,
  stake_id: null,
  fade: 0,
  use_in_room: true,
  withdrawn_at: null,
  withdrawal_reason: null,
};
const latest: Entry = { ...root, id: "new", action: "counter", day: 3, seq: 2, intensity: 20 };
const view = { id: "v", speaker: "a", partner: "b", day: 1, seq: 1, trust: 70 };
const desk: PerspectiveDesk = {
  partners: [
    { id: "b", name: "Bea" },
    { id: "c", name: "Caz" },
  ],
  rows: [],
};
const draft = (entries: Entry[] = [root], views = [view], data = desk, day = 3) =>
  draftReadings(target, "Ari", day, entries, data, views);

test("The latest approved change shapes a draft without copying source text or room consent", () => {
  const before = draft([root, latest], [view], desk, 2)[0];
  const after = draft([latest, root])[0];
  assert.equal(before.source, root.id);
  assert.equal(after.source, latest.id);
  assert.match(after.interpretation, /less worried/);
  assert.match(after.interpretation, /watching/);
  assert.doesNotMatch(JSON.stringify(after), /private|https|unmonitored|rely on|use_in_room|share/);
  assert.notEqual(before.interpretation, after.interpretation);
  assert.equal(after.partner, "b");
  assert.equal(after.expectation, "ask for evidence");
  assert.equal(draft([{ ...root, kind: "Aspiration" }])[0].expectation, "ask for evidence");
  const [peer] = draft([{ ...root, settle_when: "Name a test that could disprove this." }]);
  assert.equal(peer.expectation, null);
  assert.equal(peer.partner, null);
  assert.deepEqual(draft([root, { ...latest, withdrawn_at: "now" }]), [before]);
  assert.deepEqual(desk.rows, []);
});

test("A prediction requires one unambiguous partner and the observer’s own dated relationship", () => {
  for (const views of [
    [],
    [{ ...view, day: 4 }],
    [{ ...view, speaker: "b", partner: "a" }],
    [{ ...view, partner: "c" }],
  ]) {
    const [d] = draft([root], views);
    assert.equal(d.partner, null);
    assert.equal(d.expectation, null);
    assert.ok(d.interpretation);
  }
  for (const title of ["Beatrice might talk", "Bea and Caz", "Ari works alone"]) {
    assert.equal(draft([{ ...root, title }])[0].partner, null);
  }
  assert.equal(
    draft([root], [view], { ...desk, partners: [...desk.partners, { id: "d", name: "Bea" }] })[0].partner,
    null,
  );
  assert.equal(
    draft([root], [{ ...view, id: "later", seq: 2, trust: 30 }, view])[0].expectation,
    "hold back",
  );
});

test("A resolved, faded or corrected concern needs no task. Kept and withdrawn drafts stay quiet", () => {
  assert.deepEqual(draft([root, { ...latest, action: "resolve", intensity: 0 }]), []);
  assert.deepEqual(draft([{ ...root, fade: 30 }]), []);
  assert.deepEqual(draft([{ ...root, withdrawn_at: "now" }, latest]), []);
  const saved: Perspective = {
    id: "record",
    project_id: "film",
    character_id: "a",
    partner_id: null,
    source_id: root.id,
    previous_id: null,
    seq: 1,
    day: 1,
    interpretation: "Initial reading.",
    expectation: null,
    use_in_room: false,
    withdrawn_at: null,
    withdrawal_reason: null,
  };
  for (const row of [saved, { ...saved, withdrawn_at: "now" }]) {
    const data = { ...desk, rows: [row] };
    assert.deepEqual(draft([root], [view], data), []);
    assert.equal(draft([root, latest], [view], data)[0].source, latest.id);
  }
});

test("Keep must match the server copy, including its source and relationship revision", () => {
  const current = draft(),
    shown = { ...current[0] };
  assert.equal(checkedDraft(current, shown), current[0]);
  for (const patch of [
    { interpretation: "Substitution" },
    { partner: "c" },
    { expectation: "ask for help" as const },
  ])
    assert.equal(checkedDraft(current, { ...shown, ...patch }), undefined);
  assert.equal(checkedDraft(draft([root, latest]), shown), undefined);
  assert.equal(checkedDraft(draft([root], [{ ...view, id: "revised" }]), shown), undefined);
  assert.equal(checkedDraft([], shown), undefined);
});

test("a repeated full name suggests only that person's view and never a namesake's", () => {
  const data = { rows: [], partners: [{ id: "b", name: "Bea" }, { id: "c", name: "Bea Gray" }] };
  const entries = [{ ...root, title: "Ask Bea Gray. Bea Gray knows." }];
  const full = { ...view, id: "full", partner: "c" };
  const [card] = draft(entries, [view, full], data);
  assert.equal(card.partner, "c");
  assert.equal(card.view, "full");
  assert.equal(draft(entries, [view], data)[0].partner, null);
  const [own] = draftReadings(target, "Bea Gray", 3, entries, desk, [view]);
  assert.equal(own.partner, null);
});
