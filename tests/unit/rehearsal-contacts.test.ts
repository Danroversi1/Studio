import assert from "node:assert/strict";
import test from "node:test";
import { selectContact } from "../../lib/rehearsal/contacts";
import type { Actor, Run, Scene, Step } from "../../lib/rehearsal/types";

const request = { id: "ask", actor: "sender", day: 2, subject: "edition" };
function person(id: string, views: Actor["views"] = []): Actor {
  return {
    id,
    name: id,
    role: "supporting",
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    rate: 0,
    threshold: 50,
    scored: false,
    views,
    concerns: [],
  };
}
function source(actor: string, day = 2): Step {
  return {
    actor,
    day,
    through: "2026-01-01",
    stress: 0,
    happiness: 0,
    burden: 0,
    response: "",
    shift: 0,
    changed: false,
    crossing: false,
    cue: {
      id: "edition",
      subject: "shared-topic",
      title: "Report",
      date: "2026-01-01",
      reason: "",
      type: "Report",
      concern: "private-" + actor,
      effect: "uncertain",
      stress: 0,
      happiness: 0,
    },
  };
}
function discussion(id: string): Scene {
  const reading = {
    expected: "verify",
    nextExpected: "verify",
    basis: "private prediction",
    update: "private update",
    sourceDay: 2,
  } as const;
  return {
    day: 2,
    thread: 0,
    left: "sender",
    right: id,
    repeat: false,
    cause: "",
    question: "",
    readings: [
      { ...reading, observer: "sender", target: id, observed: "consult" },
      { ...reading, observer: id, target: "sender", observed: "verify" },
    ],
  };
}
function world(): Run {
  return { steps: ["sender", "one", "two"].map((id) => source(id)), scenes: ["one", "two"].map(discussion) };
}
const pick = (path: Run, views: Actor["views"] = [], seed = "world") =>
  selectContact(path, request, person("sender", views), seed);

test("Sender trust and respect choose the contact, with support for prior trust-only snapshots", () => {
  const path = world();
  const one = { partner: "one", trust: 70, respect: 55 },
    two = { partner: "two", trust: 70, respect: 65 };
  assert.equal(pick(path, [one, two])?.id, "two");
  assert.equal(pick(path, [{ ...one, respect: 90 }, two])?.id, "one");
  assert.equal(pick(path, [{ ...one, trust: 90 }, two])?.id, "one");
  assert.equal(pick(path, [{ partner: "one", trust: 50 }])?.id, "one");
  assert.equal(pick(path, [{ ...one, trust: 49, respect: 100 }])?.id, "two");
  assert.equal(
    pick(path, [
      { ...one, trust: 49, respect: 100 },
      { ...two, trust: 50, respect: 0 },
    ])?.id,
    "two",
  );
  assert.match(pick(path, [one, two])!.why, /trust 70 and respect 65/);
});

test("An observed request for evidence on this exact report wins an otherwise equal comparison", () => {
  const path = world();
  const index = pick(path)?.id === "one" ? 1 : 0;
  const other = path.scenes[index];
  const initial = pick(path);
  other.readings[0].expected = "verify";
  other.readings[1].sourceDay = 1;
  path.steps.find((s) => s.actor === other.right)!.day = 1;
  assert.deepEqual(pick(path), initial);
  other.readings[0].observed = "verify";
  const selected = pick(path)!;
  assert.equal(selected.id, other.right);
  assert.match(selected.why, /heard this person ask for evidence/);
  assert.doesNotMatch(selected.why, /seeded/);
  const altered = structuredClone(other);
  altered.day = 3;
  other.readings[0].observed = "consult";
  path.scenes.push(altered);
  assert.deepEqual(pick(path), initial);
});

test("A seeded tie is stable across reordered rows, unrelated participants and future sources", () => {
  const path = world(),
    original = structuredClone(path);
  const selected = pick(path)!;
  assert.deepEqual(path, original);
  assert.match(selected.why, /seeded draw/);
  assert.doesNotMatch(selected.why, /private/);
  const unrelated = discussion("third");
  unrelated.readings[0].sourceDay = undefined;
  path.scenes.unshift(unrelated);
  path.steps.push(source("third"), source("one", 3));
  path.steps.reverse();
  path.scenes.reverse();
  for (const s of path.scenes) s.readings.reverse();
  assert.deepEqual(pick(path), selected);
  assert.equal(new Set(Array.from({ length: 40 }, (_, i) => pick(path, [], String(i))!.id)).size, 2);
});

test("The other person's private judgments and reverse view cannot select or reveal a contact", () => {
  const path = world();
  const selected = pick(path);
  for (const s of path.scenes) {
    s.readings[1].basis = "secret";
    s.readings[1].expected = "pause";
    s.readings[1].nextExpected = "press";
    s.readings[1].update = "new private opinion";
  }
  assert.deepEqual(pick(path), selected);
  const reverse = person("one", [{ partner: "sender", trust: 100, respect: 100 }]);
  assert.equal(selectContact(path, request, reverse, "world"), undefined);
});

test("Neither a bystander nor a different report version provides a route", () => {
  for (const edit of [
    "other edition",
    "market",
    "future",
    "unwitnessed",
    "absent",
    "pause",
    "earlier day",
    "missing source",
  ]) {
    const path = world();
    for (const s of path.scenes) {
      const step = path.steps.find((t) => t.actor === s.right)!;
      if (edit === "other edition") step.cue!.id = "revision";
      if (edit === "market") step.cue!.type = "Market";
      if (edit === "future") step.day = s.readings[1].sourceDay = 3;
      if (edit === "unwitnessed") s.readings[1].observed = "consult";
      if (edit === "absent") s.right = "bystander";
      if (edit === "pause") s.readings[0].observed = "pause";
      if (edit === "earlier day") s.day = 1;
      if (edit === "missing source") s.readings[0].sourceDay = undefined;
    }
    assert.equal(pick(path), undefined, edit);
  }
});

test("Prior experience can displace the original first choice but cannot invent a new witness", () => {
  const path = world();
  const p = person("sender");
  const original = selectContact(path, request, p, "seed")!;
  const past = source("sender", 4);
  past.viewChanges = [
    {
      day: 4,
      partner: original.id,
      kind: "waiting",
      request: "earlier",
      why: "No reply",
      view: { waiting: 1, late: 0, pressure: 0, prompt: 0, trust: null, respect: null },
    },
  ];
  path.steps.push(past);
  assert.deepEqual(selectContact(path, request, p, "seed", 4), original);
  const next = selectContact(path, request, p, "seed", 5)!;
  assert.notEqual(next.id, original.id);
  assert.match(next.why, /previous leader.*Day 4/);
  const trusted = person("sender", [{ partner: original.id, trust: 50 }]);
  past.viewChanges[0].view.trust = 50;
  assert.equal(selectContact(path, request, trusted, "seed", 5)?.id, original.id);
  past.viewChanges[0].view.trust = 48;
  assert.equal(selectContact(path, request, trusted, "seed", 5)?.id, next.id);
  path.scenes = path.scenes.filter((s) => s.right === original.id);
  assert.equal(selectContact(path, request, trusted, "seed", 5)?.cautious, true);
});

test("Any outstanding cost breaks an unrated tie. The size matters across a known two-point gap", () => {
  const path = world();
  const lead = pick(path)!.id;
  const other = lead === "one" ? "two" : "one";
  const prior = source("sender", 4);
  path.steps.push(prior);
  function choice(gap: number | null, waitCost: number) {
    const trust = gap == null ? null : 60 + gap;
    const p = person(
      "sender",
      trust == null
        ? []
        : [
            { partner: lead, trust },
            { partner: other, trust: 60 },
          ],
    );
    prior.viewChanges = [
      {
        day: 4,
        partner: lead,
        kind: "waiting",
        request: "older",
        why: "Private",
        view: { waiting: 1, prompt: 0, late: 0, pressure: 0, respect: null, trust, waitCost },
      },
    ];
    return selectContact(path, request, p, "world", 5)?.id;
  }
  assert.equal(choice(null, 0), lead);
  for (const n of [1, 2, 4]) assert.equal(choice(null, n), other);
  assert.equal(choice(2, 1), lead);
  assert.equal(choice(2, 4), other);
  assert.equal(choice(5, 4), lead);
});
