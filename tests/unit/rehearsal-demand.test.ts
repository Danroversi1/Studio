import assert from "node:assert/strict";
import test from "node:test";
import { communicationDecision } from "../../lib/rehearsal/communication";
import { decisionBook } from "../../lib/rehearsal/decision";
import { demandEffect, recordDemand, type DemandStudy } from "../../lib/rehearsal/demand";
import { recordExchanges, viewBefore } from "../../lib/rehearsal/exchange-memory";
import type { Actor, Letter, Run, Scene, Step } from "../../lib/rehearsal/types";

const letter = (request: string, sent: number, sender = "a"): Letter => ({
  request,
  sent,
  sender,
  text: "A comparison",
  question: "Check it?",
});
const hold = (request: string, sender = "a"): NonNullable<Step["answer"]> => ({
  request,
  sender,
  kind: "hold",
  text: "Check it.",
  why: "Private reason",
});
const press = (request: string, sent: number, from = "a") => ({
  request,
  sent,
  from,
  text: "Today?",
  demand: true,
});
const gentle = (request: string, sent: number, from = "a") => ({
  request,
  sent,
  from,
  text: "Still possible?",
  gentle: true,
});

function fixture(trust?: number, flags: Partial<DemandStudy> = {}) {
  const study: DemandStudy = { personal: true, fade: false, repair: true, ...flags };
  const person: Actor = {
    id: "b",
    name: "Reader",
    role: "supporting",
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    threshold: 80,
    rate: 10,
    scored: false,
    views: trust === undefined ? [] : [{ partner: "a", trust }],
    concerns: [],
  };
  const path: Run = { steps: [], scenes: [] };
  function day(date: number, data: Partial<Step> = {}) {
    const today: Step = {
      actor: "b",
      day: date,
      through: null,
      stress: 0,
      happiness: 0,
      burden: 0,
      response: "",
      shift: 0,
      changed: false,
      crossing: false,
      ...data,
    };
    path.steps.push(today);
    recordExchanges(person, path, today);
    recordDemand(person, path, today, study);
    return today;
  }
  function first(stress = 60, happiness = 0) {
    day(2, { inbox: [letter("one", 1)] });
    day(3, { answer: hold("one") });
    return day(4, { stress, happiness, notices: [press("one", 3)] });
  }
  function repeat() {
    day(6, { inbox: [letter("two", 5)] });
    day(7, { answer: hold("two") });
  }
  const effect = (date: number, partner = "a") => demandEffect(path, "b", partner, date, study);
  return { person, path, day, first, repeat, effect, study };
}

test("The recipient can read the same demand as a doubt, a need or an open question", () => {
  for (const [trust, stress, happiness, delta] of [
    [undefined, 0, 0, 0],
    [49, 0, 0, -1],
    [50, 0, 0, 0],
    [59, 0, 0, 0],
    [60, 0, 0, 1],
    [60, 32, 0, 0],
    [60, 60, 0, -1],
    [60, 48, -20, -1],
    [60, 48, 0, 0],
  ] as const) {
    const { first, effect, path } = fixture(trust);
    const moment = first(stress, happiness);
    assert.equal(moment.receptions?.length, 1);
    assert.equal(effect(4), 0);
    assert.equal(effect(5), delta);
    assert.equal(viewBefore(path, "b", "a", 5)?.view.trust, trust ?? null);
  }
  const uniform = fixture(80, { personal: false });
  uniform.first(0);
  assert.equal(uniform.effect(5), -1);
});

function consult(day: number, observer = "b", target = "a"): Scene {
  return {
    day,
    left: observer,
    right: target,
    thread: 0,
    cause: "Shared report",
    question: "Help?",
    repeat: false,
    readings: [
      {
        observer,
        target,
        observed: "consult",
        expected: "pause",
        nextExpected: "consult",
        basis: "",
        update: "",
      },
    ],
  };
}

test("Only distinct earlier days of first-hand help-seeking by this sender count", () => {
  const read = (...scenes: Scene[]) => {
    const { first, effect, path } = fixture();
    path.scenes.push(...scenes);
    first(0);
    return effect(5);
  };
  assert.equal(read(consult(1), consult(2)), 1);
  assert.equal(read(consult(1), consult(1), consult(4), consult(5)), 0);
  assert.equal(read(consult(1), consult(2, "a", "b"), consult(3, "b", "other")), 0);
});

test("Private sender state, later events, and another correspondent cannot change the earlier reading", () => {
  const baseline = fixture(),
    edited = fixture();
  const { day, path, first, study, effect } = edited;
  const other = day(1);
  path.steps.push(
    { ...other, actor: "a", stress: 100, response: "SECRET", happiness: -100 },
    { ...other, actor: "b", day: 9, notices: [press("later", 8)] },
  );
  assert.deepEqual(first(0).receptions, baseline.first(0).receptions);
  assert.equal(effect(5), 0);
  day(5, { inbox: [letter("new", 4, "c")] });
  day(6, { answer: hold("new", "c") });
  day(7, { stress: 65, notices: [press("new", 6, "c")] });
  assert.equal(effect(8, "c"), -1);
  assert.equal(effect(8), 0);
  assert.equal(demandEffect(path, "c", "b", 8, study), 0);
  assert.equal(effect(5, "c"), 0);
});

test("Unlinked demands and duplicate deliveries cannot start or renew the same clock", () => {
  const { day, effect } = fixture(undefined, { fade: true });
  day(2, { inbox: [letter("one", 1)] });
  day(3, { stress: 70, notices: [press("unseen", 2), press("one", 3), press("one", 2, "c")] });
  assert.equal(effect(4), 0);
  const notice = press("one", 3);
  const arrived = day(4, { stress: 70, notices: [notice, notice] });
  assert.equal(arrived.receptions?.length, 1);
  day(12, { stress: 70, notices: [notice] });
  assert.equal(effect(18), -0.5);
  assert.equal(effect(32), -0.25);
});

test("Another demand while doubt is active renews a single cost even as the reader calms down", () => {
  const { first, repeat, day, effect } = fixture(80, { fade: true });
  first();
  repeat();
  day(8, { notices: [press("two", 7)] });
  assert.equal(effect(22), -0.5);
  assert.equal(effect(36), -0.25);
  const supportive = fixture(80, { fade: true });
  supportive.first(0);
  assert.equal(supportive.effect(18), 0.5);
});

test("A later gentle request can clear a doubt going forward without rewriting the demand or rewarding trust", () => {
  for (const repair of [false, true]) {
    const { first, repeat, day, path, effect, person } = fixture(65, { repair });
    const received = first();
    const earlier = structuredClone(received);
    repeat();
    const msg = gentle("two", 8);
    const arrived = day(9, { notices: [msg] });
    assert.deepEqual(arrived.notices, [msg]);
    assert.equal(effect(9), -1);
    assert.equal(effect(10), repair ? 0 : -1);
    assert.deepEqual(received, earlier);
    assert.equal(viewBefore(path, "b", "a", 10)?.view.pressure, 1);
    assert.deepEqual(person.views, [{ partner: "a", trust: 65 }]);
  }
});

test("A soft follow-up requires a new received request, prior help and a later message from the same person", () => {
  const inquiry = gentle("two", 8);
  const inbox = { inbox: [letter("two", 5)] };
  const helped = { answer: hold("two") };
  const message = { notices: [inquiry] };
  const invalid: [Partial<Step>, Partial<Step>, Partial<Step>][] = [
    [{}, helped, message],
    [{ inbox: [letter("two", 4)] }, helped, message],
    [{ inbox: [letter("two", 5, "c")] }, helped, message],
    [inbox, {}, message],
    [inbox, { answer: { ...hold("two"), kind: "continue" } }, message],
    [inbox, { answer: hold("two", "c") }, message],
    [inbox, { answer: hold("other") }, message],
    [inbox, helped, {}],
    [inbox, helped, { notices: [gentle("two", 8, "c")] }],
    [inbox, helped, { notices: [gentle("one", 8)] }],
    [inbox, helped, { notices: [gentle("two", 9)] }],
    [inbox, helped, { notices: [gentle("two", 6)] }],
    [inbox, helped, { notices: [{ ...inquiry, gentle: false }] }],
  ];
  for (const [received, answer, notice] of invalid) {
    const { first, day, effect } = fixture();
    first();
    day(6, received);
    day(7, answer);
    day(9, notice);
    assert.equal(effect(10), -1, JSON.stringify([received, answer, notice]));
  }
});

test("A rejected repair cannot take effect later just because the reader has calmed down", () => {
  for (const [trust, stress] of [
    [40, 0],
    [undefined, 32],
    [65, 75],
  ] as const) {
    const { first, day, repeat, effect } = fixture(trust);
    first();
    repeat();
    day(9, { stress, notices: [gentle("two", 8)] });
    day(10, { notices: [gentle("two", 8)] });
    assert.equal(effect(11), -1);
  }
});

test("Only a delivered acknowledgment of the reader's later outgoing request can repair by this route", () => {
  const ack = { kind: "ack" as const, from: "a", request: "mine", sent: 8, text: "Checking." };
  for (const [feedback, expected] of [
    [ack, 0],
    [{ ...ack, from: "c" }, -1],
    [{ ...ack, request: "one" }, -1],
    [{ ...ack, sent: 7 }, -1],
  ] as const) {
    const { first, day, effect } = fixture(65);
    first();
    day(6, { dispatch: { kind: "share", request: "mine", recipient: "a", text: "Check?", why: "Private" } });
    day(7);
    day(8);
    day(9, { feedback: [feedback] });
    assert.equal(effect(9), -1);
    assert.equal(effect(10), expected);
  }
});

test("An unrated sender can be heard as needing help after supplying a requested example", () => {
  for (const linked of [false, true]) {
    const { day, effect } = fixture();
    day(2, { inbox: [letter("prior", 1)] });
    day(3, { answer: { ...hold("prior"), kind: "ask" } });
    day(4);
    day(5);
    day(6, { inbox: [{ ...letter("example", 5), inReplyTo: linked ? "prior" : "other" }] });
    day(7, { inbox: [letter("new", 6)] });
    day(8, { answer: hold("new") });
    day(9, { notices: [press("new", 8)] });
    assert.equal(effect(10), linked ? 1 : 0);
  }
});

test("Communication keeps its habit and draw while a reading changes the odds", () => {
  for (const [habit, base] of [
    ["check_first", 2],
    ["update_early", 4],
  ] as const) {
    for (const [stress, adjustment] of [
      [0, 0.5],
      [32, 0],
      [60, -0.5],
    ] as const) {
      const { path, first, study } = fixture(65, { fade: true });
      first(stress);
      const reader = { actor: "b", day: 18, answer: hold("new") };
      const run = (applyPressure: boolean) =>
        communicationDecision(path, reader, "calendar", {
          habits: new Map([["b", habit]]),
          applyPressure,
          response: study,
        })!.communication;
      const on = run(true),
        off = run(false);
      assert.equal(off.slots, base);
      assert.equal(on.baseSlots, base);
      assert.deepEqual(on, { ...off, slots: base + adjustment });
    }
  }
});

test("Only outstanding doubt costs a science request and preferences remain unchanged", () => {
  for (const [stress, repair, delta] of [
    [60, false, -0.01],
    [60, true, undefined],
    [0, false, undefined],
    [32, false, undefined],
  ] as const) {
    const { path, person, first, study, day, repeat } = fixture(65, { fade: true, repair });
    first(stress);
    repeat();
    day(9, { notices: [gentle("two", 8)] });
    const fact = { actor: "b", concern: "test", subject: "test", id: "observation", day: 17 };
    const step = day(18);
    const run = (applyPressure: boolean) => {
      const seed = {
        actors: [person],
        day: 1,
        today: "2026-01-20",
        anchor: "2026-01-01",
        regions: [],
        exposures: [],
        relationshipLearning: true,
      };
      const book = decisionBook(seed, true, undefined, undefined, {
        habits: new Map(),
        applyPressure,
        response: study,
      });
      book.receive(fact);
      return book.decide(path, step, fact, "a", true);
    };
    const on = run(true),
      off = run(false);
    assert.equal(off.context, undefined);
    assert.equal(on.context?.delta, delta);
    assert.deepEqual(on.values, off.values);
  }
});

test("Pressure already delivered on the same delayed check cannot count as a previous exchange", () => {
  const { path, study, first } = fixture(65);
  first(60);
  const receipt = communicationDecision(path, { actor: "b", day: 7, answer: hold("one") }, "calendar", {
    habits: new Map([["b", "check_first"]]),
    applyPressure: true,
    response: study,
  })!.communication;
  assert.equal(receipt.demandDay, null);
  assert.equal(receipt.slots, receipt.baseSlots);
});
