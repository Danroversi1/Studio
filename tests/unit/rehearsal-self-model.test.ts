import assert from "node:assert/strict";
import test from "node:test";
import type { Observed } from "../../lib/rehearsal/aftermath";
import { selfModel } from "../../lib/rehearsal/self-model";
import type { Actor, Run, Seed, Step } from "../../lib/rehearsal/types";

const request = "private-request-id";
const step = (actor: string, day: number, stress: number): Step => ({
  actor,
  day,
  stress,
  through: null,
  happiness: 2,
  burden: 0,
  response: "private reaction",
  shift: 0,
  changed: false,
  crossing: false,
});

function fixture() {
  const observer: Actor = {
    id: "A",
    name: "Ada",
    role: "supporting",
    stress: 4,
    happiness: 21,
    restStress: -6,
    restHappiness: 24,
    rate: 17,
    threshold: 65,
    scored: false,
    views: [{ partner: "B", trust: 0, respect: 80 }],
    concerns: [
      {
        id: "distraction",
        title: "Other concern",
        test: "Not relevant",
        kind: "Fear",
        intensity: 95,
        fade: 0,
      },
      {
        id: "task",
        title: "Keep a promise",
        test: "Private objective",
        kind: "Aspiration",
        intensity: 60,
        fade: 3,
      },
    ],
  };
  const partner: Actor = {
    ...observer,
    id: "B",
    name: "Bo",
    threshold: 51,
    restStress: 34,
    views: [{ partner: "A", trust: 99, respect: 8 }],
    concerns: [
      {
        id: "deadline",
        title: "Meet a deadline",
        test: "Other private objective",
        kind: "Fear",
        intensity: 35,
        fade: 1,
      },
    ],
  };
  const seed: Seed = {
    actors: [observer, partner],
    day: 7,
    today: "2026-01-16",
    anchor: null,
    regions: [],
    exposures: [],
  };
  const sent = step("A", 9, 35),
    read = step("B", 11, 61);
  sent.dispatch = { request, kind: "share", recipient: "B", text: "Request", why: "Private reasoning" };
  read.answer = { request, kind: "hold", sender: "A", text: "Stopped work", why: "Private reasoning" };
  const path: Run = {
    steps: [sent, read, step("B", 12, 47), step("A", 12, 66), step("A", 13, 13)],
    scenes: [],
  };
  const event = (s: Step, concern: string): Observed => ({
    receipt: {
      actor: s.actor,
      day: 12,
      actionDay: s.day,
      request,
      id: "receipt",
      text: "Observation",
      kind: s.dispatch ? "silence" : "checked",
    },
    concurrent: false,
    action: {
      step: s,
      request,
      fact: { actor: s.actor, concern, day: s.day - 1, id: "fact", subject: "report" },
      pick: {
        action: "verify",
        values: { verify: 0.6 },
        seed: "private-seed",
        situation: "test",
        why: "Private choice",
        route: s.dispatch ? "outside" : "reader",
      },
    },
  });
  return { seed, path, sent: event(sent, "task"), read: event(read, "deadline"), observer, partner };
}

test("Only the observer's dated state, specific concern and own view reach the personal reading", () => {
  const { seed, path, sent, read, partner } = fixture();
  const expected = {
    restStress: -6,
    restHappiness: 24,
    recoveryPercent: 17,
    breakingPoint: 65,
    currentStress: 66,
    currentHappiness: 2,
    correspondent: { name: "Bo", trust: 0, respect: 80 },
    activeConcern: { title: "Keep a promise", kind: "Aspiration", intensity: 45 },
    otherActiveConcerns: [{ title: "Other concern", kind: "Fear", intensity: 95 }],
  };
  assert.deepEqual(selfModel(seed, path, sent), expected);
  const receiver = selfModel(seed, path, read);
  assert.deepEqual(receiver.correspondent, { name: "Ada", trust: 99, respect: 8 });
  assert.deepEqual(receiver.activeConcern, { title: "Meet a deadline", kind: "Fear", intensity: 30 });
  assert.equal(receiver.currentStress, 47);
  partner.views[0].trust = 11;
  partner.restStress = -80;
  partner.concerns[0].title = "Changed in private";
  read.action.step.answer!.kind = "continue";
  path.steps.at(-1)!.stress = 84;
  path.steps.reverse();
  seed.actors.reverse();
  assert.deepEqual(selfModel(seed, path, sent), expected);
});

test("Unrated contacts stay unknown, old views can lack respect and expired concerns stay quiet", () => {
  const { seed, path, sent, observer } = fixture();
  observer.views = [{ partner: "B", trust: 42 }];
  assert.deepEqual(selfModel(seed, path, sent).correspondent, { name: "Bo", trust: 42, respect: null });
  observer.views = [];
  observer.concerns[1].fade = 12;
  const model = selfModel(seed, path, sent);
  assert.deepEqual(model.correspondent, { name: "Bo", trust: null, respect: null });
  assert.equal(model.activeConcern, null);
});

test("A private act has no correspondent, even if a possible recipient is listed", () => {
  const { seed, path, sent } = fixture();
  for (const kind of ["audit", "wait", "withhold"] as const) {
    sent.action.step.dispatch!.kind = kind;
    assert.equal(selfModel(seed, path, sent).correspondent, null);
  }
});

test("Missing or ambiguous dated evidence never falls back to an opening, a partner or a later day", () => {
  const { seed, path, sent } = fixture();
  const check = () => selfModel(seed, path, sent);
  path.steps.push(step("A", 12, 12));
  assert.throws(check, /observer context/);
  path.steps.pop();
  sent.action.fact.actor = "B";
  assert.throws(check, /observer context/);
  sent.action.fact.actor = "A";
  path.steps = path.steps.filter((s) => s.day !== 12 || s.actor !== "A");
  assert.throws(check, /observer context/);
});

test("The reader sees the observer's own mood after waiting with only the numeric wait response", () => {
  const { seed, path, sent, read } = fixture();
  const me = path.steps.find((s) => s.actor === "A" && s.day === 12)!;
  me.happiness = -34;
  me.silence = { before: 63, rise: 3, waitingDays: 1, reading: "Private director description" };
  const self = selfModel(seed, path, sent);
  assert.deepEqual(self.silence, { before: 63, rise: 3, waitingDays: 3 });
  assert.equal(self.currentStress, 66);
  assert.equal(self.currentHappiness, -34);
  assert.equal(selfModel(seed, path, read).silence, undefined);
  const unrelated = structuredClone(sent);
  unrelated.receipt.kind = "checked";
  assert.equal(selfModel(seed, path, unrelated).silence, undefined);
  me.happiness = NaN;
  assert.throws(() => selfModel(seed, path, sent), /observer context/);
});

test("Other concerns fade independently and contribute only bounded titles, kind and intensity", () => {
  const { seed, path, sent, observer } = fixture();
  const more = observer.concerns[0];
  observer.concerns.push(
    { ...more, id: "faded", title: "Expired", intensity: 5, fade: 1 },
    { ...more, id: "extra", title: "One\n two", intensity: 50, fade: 2, commitment: "Private" },
    {
      ...more,
      id: "long",
      title: "https://example.test/a\n<red>\u0000\u2066" + "🍊".repeat(200),
      intensity: 66,
      fade: 5,
    },
  );
  const before = selfModel(seed, path, sent);
  observer.concerns.reverse();
  assert.deepEqual(selfModel(seed, path, sent), before);
  assert.equal(before.activeConcern?.title, "Keep a promise");
  assert.equal(before.otherActiveConcerns.length, 3);
  assert.deepEqual(
    before.otherActiveConcerns.map((c) => c.intensity),
    [95, 41, 40],
  );
  assert.deepEqual(before.otherActiveConcerns[1], {
    title: "red " + "🍊".repeat(156),
    kind: "Fear",
    intensity: 41,
  });
  assert.doesNotMatch(JSON.stringify(before), /Private|https|Expired|deadline|reason|commitment/);
});
