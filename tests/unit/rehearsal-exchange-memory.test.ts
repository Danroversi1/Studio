import type { WaitReading } from "../../lib/rehearsal/silence-reading";
import assert from "node:assert/strict";
import test from "node:test";
import {
  exchangeCost,
  recordExchanges,
  responseWeight,
  viewBefore,
} from "../../lib/rehearsal/exchange-memory";
import type { Actor, Letter, Run, Step } from "../../lib/rehearsal/types";

const sent = (request: string, recipient = "b"): Step["dispatch"] => ({
  kind: "share",
  request,
  recipient,
  text: "Compare these.",
  why: "Private motive",
});
const message = (request: string, sent: number, from = "b") => ({ request, sent, from, text: "Visible" });
const letter = (request: string, sent: number, inReplyTo?: string): Letter => ({
  request,
  sent,
  inReplyTo,
  sender: "b",
  text: "Example",
  question: "Check?",
});
const ask = (request: string): Step["answer"] => ({
  request,
  sender: "b",
  kind: "ask",
  text: "Another?",
  why: "Private reason",
});

function fixture(views: Actor["views"] = [{ partner: "b", trust: 62, respect: 70 }]) {
  const person: Actor = {
    id: "a",
    name: "Observer",
    role: "supporting",
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    threshold: 60,
    rate: 10,
    scored: false,
    concerns: [],
    views,
  };
  const path: Run = { steps: [], scenes: [] };
  function day(
    day: number,
    data: Partial<Step> = {},
    without?: string,
    readings?: ReadonlyMap<string, WaitReading>,
  ) {
    const s: Step = {
      day,
      actor: "a",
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
    path.steps.push(s);
    recordExchanges(person, path, s, without, readings);
    return s;
  }
  return { day, person, path, before: (date: number) => viewBefore(path, "a", "b", date) };
}

test("Even an anxious observer waits for the first possible round trip. Forecasts start the next day", () => {
  const { day, before, person, path } = fixture();
  day(1, { dispatch: sent("r") });
  const worried = day(2, {
    stress: 59,
    silence: { before: 55, waitingDays: 1, rise: 4, reading: "Worried" },
  });
  assert.equal(worried.viewChanges, undefined);
  assert.equal(day(3).viewChanges, undefined);
  const close = day(4);
  assert.equal(before(4), undefined);
  const change = before(5)!;
  assert.equal(change.kind, "waiting");
  assert.deepEqual(change.view, { waiting: 1, late: 0, prompt: 0, pressure: 0, trust: 62, respect: 70 });
  assert.equal(exchangeCost(person, close, change, false), -0.04);
  assert.equal(exchangeCost(person, { ...close, stress: 60 }, change, false), -0.1);
  assert.ok(exchangeCost(person, close, change, true) === 0);
  recordExchanges(person, path, close);
  assert.equal(close.viewChanges?.length, 1);
  assert.equal(day(5).viewChanges, undefined);
  assert.equal(viewBefore(path, "b", "a", 6), undefined);
  assert.equal(viewBefore(path, "a", "c", 6), undefined);
});

test("A partner's private choices, later deliveries and unrelated mail cannot change an earlier forecast", () => {
  const evidence = (extra: boolean) => {
    const { person, path, day, before } = fixture();
    const send = day(1, { dispatch: sent("r") });
    day(2);
    day(3);
    if (extra) {
      path.steps.push(
        {
          ...send,
          actor: "b",
          day: 3,
          stress: 90,
          answer: { ...ask("r")!, kind: "hold" },
          dispatch: undefined,
        },
        { ...send, day: 6, feedback: [message("r", 5)], dispatch: undefined },
      );
    }
    const current = day(
      4,
      extra
        ? { feedback: [message("r", 3, "c"), message("other", 3), message("r", 1), message("r", 4)] }
        : {},
    );
    assert.throws(() => recordExchanges(person, path, { ...current, actor: "b" }), /Wrong observer/);
    return before(5);
  };
  assert.equal(evidence(false)?.kind, "waiting");
  assert.deepEqual(evidence(true), evidence(false));
  const { day } = fixture();
  day(1, { dispatch: sent("r") });
  day(3);
  assert.equal(day(4).viewChanges, undefined);
});

test("Prompt replies preempt silence, score once per thread, and never give a stress bonus", () => {
  const { day, person, before } = fixture();
  for (let i = 1; i <= 4; i++)
    day(i, { dispatch: sent("r" + i), ...(i === 4 && { feedback: [message("r1", 3)] }) });
  const first = before(5)!;
  assert.equal(first.kind, "prompt");
  assert.equal(responseWeight(first.view), 2);
  for (let i = 2; i <= 4; i++) day(i + 3, { feedback: [message("r" + i, i + 2)] });
  const replay = day(8, { stress: 60, feedback: [message("r1", 3)] });
  assert.equal(replay.viewChanges, undefined);
  const latest = before(9)!;
  assert.equal(latest.view.prompt, 4);
  assert.equal(latest.view.waiting, 0);
  assert.equal(responseWeight(latest.view), 6);
  assert.equal(exchangeCost(person, replay, latest, false), 0.06);
});

test("Only independent missing answers reduce trust. Late corrections leave the past intact", () => {
  const { day, before, person } = fixture();
  for (let i = 1; i <= 5; i++) day(i, { dispatch: sent("r" + i) });
  for (let i = 6; i <= 8; i++) day(i);
  assert.equal(before(6)?.view.trust, 60);
  const waiting = before(9)!;
  assert.equal(waiting.view.waiting, 5);
  assert.equal(waiting.view.trust, 56);
  assert.equal(responseWeight(waiting.view), -6);
  const corrected = day(9, {
    feedback: [message("r1", 8), message("r2", 8), message("r3", 8), message("r4", 8)],
  });
  assert.equal(corrected.viewChanges?.length, 4);
  assert.equal(before(9)?.view.trust, 56);
  assert.deepEqual(before(10)?.view, { waiting: 1, late: 4, prompt: 0, pressure: 0, trust: 62, respect: 70 });
  assert.deepEqual(person.views, [{ partner: "b", trust: 62, respect: 70 }]);
  const low = fixture([{ partner: "b", trust: 1 }]);
  low.day(1, { dispatch: sent("a") });
  low.day(2, { dispatch: sent("b") });
  low.day(3);
  low.day(4);
  low.day(5);
  assert.equal(low.before(6)?.view.trust, 0);
});

test("A delivered, linked new comparison adds respect once. A reminder cannot claim its credit", () => {
  const { day, before } = fixture();
  day(1, { answer: ask("r") });
  day(2);
  day(3);
  day(4, {
    inbox: [
      letter("r", 3, "r"),
      letter("other", 3),
      letter("copy", 1, "r"),
      letter("copy", 4, "r"),
      { ...letter("copy", 3, "r"), sender: "c" },
    ],
  });
  assert.equal(before(5)?.kind, "waiting");
  day(5, { notices: [message("r", 4)] });
  assert.equal(before(6)?.kind, "late");
  assert.equal(before(6)?.view.respect, 70);
  day(6, { inbox: [letter("new", 5, "r")] });
  assert.equal(before(7)?.kind, "example");
  assert.equal(before(7)?.view.respect, 72);
  assert.equal(before(7)?.view.late, 1);
  assert.equal(day(7, { inbox: [letter("new", 5, "r")] }).viewChanges, undefined);
});

test("Respect is capped and missing ratings stay unknown even when the observer has evidence", () => {
  for (const [opening, trust, respect] of [
    [[], null, null],
    [[{ partner: "b", trust: 70 }], 70, null],
    [[{ partner: "b", trust: 70, respect: 66 }], 70, 72],
    [[{ partner: "b", trust: 70, respect: 99 }], 70, 100],
  ] as [Actor["views"], number | null, number | null][]) {
    const { day, before, person } = fixture(structuredClone(opening));
    for (let i = 1; i <= 13; i += 4) {
      day(i, { answer: ask("r" + i) });
      day(i + 1);
      day(i + 2);
      day(i + 3, { inbox: [letter("new" + i, i + 2, "r" + i)] });
    }
    assert.deepEqual(before(17)?.view, { prompt: 4, waiting: 0, late: 0, pressure: 0, trust, respect });
    assert.deepEqual(person.views, opening);
  }
});

test("Only delivered demands from a known exchange count, in either direction, once per thread", () => {
  const { day, before, person } = fixture();
  const demand = (id: string, when: number, from = "b") => ({ ...message(id, when, from), demand: true });
  day(1, { dispatch: sent("out") });
  day(2, { inbox: [letter("in", 1), letter("more", 1), letter("last", 1)] });
  const quiet = day(3, {
    notices: [message("in", 2), demand("unseen", 2), demand("in", 2, "c"), demand("in", 1), demand("in", 3)],
  });
  assert.equal(quiet.viewChanges, undefined);
  day(4, { feedback: [message("out", 3)], notices: [demand("in", 3), demand("in", 3)] });
  const first = before(5)!;
  assert.equal(first.view.pressure, 1);
  assert.equal(exchangeCost(person, quiet, first, true), -0.02);
  day(5);
  const latest = day(6, { notices: [demand("out", 5), demand("more", 5), demand("last", 5)] });
  assert.equal(before(7)?.view.pressure, 4);
  assert.equal(exchangeCost(person, latest, before(7)!, true), -0.06);
  assert.equal(exchangeCost(person, latest, before(7)!, false), 0.02);
});

test("Omitting a specific silence or reply for replay cannot manufacture a partner update", () => {
  for (const kind of ["ask", "silence"]) {
    const { day, before } = fixture();
    day(1, { dispatch: sent("r") });
    day(2);
    day(3);
    day(
      4,
      kind === "ask" ? { feedback: [message("r", 3)] } : {},
      JSON.stringify(["exchange", "a", "r", 1, kind]),
    );
    assert.equal(before(5), undefined);
  }
});

test("Only repeated doubts reduce known trust. Late evidence retires the correct weight and restores trust", () => {
  for (const [impression, trust, weight] of [
    ["overlooked", 60, -6],
    ["allow_time", 62, -2],
    ["open", 62, 0],
  ] as const) {
    const { day, before } = fixture();
    const readings = new Map<string, WaitReading>();
    for (let i = 1; i <= 2; i++) {
      day(i, { dispatch: sent("r" + i) });
      readings.set(JSON.stringify(["exchange", "a", "r" + i, i, "silence"]), {
        source: "judge",
        impression,
        day: i + 1,
      });
    }
    day(3);
    day(4, {}, undefined, readings);
    assert.equal(before(5)?.view.trust, 62);
    day(5, {}, undefined, readings);
    assert.equal(before(6)?.view.trust, trust);
    assert.equal(before(6)?.view.respect, 70);
    assert.equal(responseWeight(before(6)!.view), weight);
    day(6, { feedback: [message("r1", 5)] }, undefined, readings);
    assert.equal(before(7)?.view.trust, 62);
    assert.equal(before(7)?.view.waiting, 1);
    assert.equal(before(7)?.view.late, 1);
    assert.equal(before(6)?.view.trust, trust);
  }
});

test("A late acknowledgment closes its own wait without rewarding competence or erasing earlier days", () => {
  const { day, before } = fixture();
  day(1, { dispatch: sent("a") });
  day(2, { dispatch: sent("b") });
  day(3);
  day(4);
  day(5);
  const ack = { ...message("a", 5), kind: "ack" as const };
  day(6, { feedback: [ack, ack] });
  assert.equal(before(6)!.view.trust, 60);
  assert.deepEqual(before(7)!.view, { trust: 62, respect: 70, waiting: 1, late: 0, prompt: 0, pressure: 0 });
  assert.equal(day(7, { feedback: [ack] }).viewChanges, undefined);
});

test("A synthetic ten-point lead survives one miss and ties after three independent fears of being overlooked", () => {
  for (const impression of ["allow_time", "overlooked"] as const) {
    const { day, before } = fixture([{ partner: "b", trust: 75 }]);
    const readings = new Map<string, WaitReading>();
    for (let i = 1; i <= 4; i++) {
      const start = (i - 1) * 4 + 1;
      day(start, { dispatch: sent("r" + i) });
      readings.set(JSON.stringify(["exchange", "a", "r" + i, start, "silence"]), {
        day: start + 1,
        impression,
        source: "judge",
      });
      day(start + 1);
      day(start + 2);
      day(start + 3, {}, undefined, readings);
      const v = before(start + 4)!.view;
      const lead = v.trust! + responseWeight(v) - 65;
      assert.equal(lead, impression === "allow_time" ? 10 - i : [6, 2, 0, -2][i - 1]);
    }
  }
});
