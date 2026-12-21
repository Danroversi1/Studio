import assert from "node:assert/strict";
import test from "node:test";
import { communicationDecision } from "../../lib/rehearsal/communication";
import { demandEffect, recordDemand, type DemandStudy } from "../../lib/rehearsal/demand";
import { recordExchanges } from "../../lib/rehearsal/exchange-memory";
import { GradedSample } from "../../lib/rehearsal/graded-sample";
import type { Actor, Run, Step } from "../../lib/rehearsal/types";

function fixture(index = 0, flags: Partial<DemandStudy> = {}) {
  const study: DemandStudy = {
    personal: true, fade: true, repair: true,
    graded: new GradedSample(index, "b", "a", "two", "three"), ...flags,
  };
  const reader: Actor = {
    id: "b", name: "Reader", role: "supporting", rate: 10, threshold: 80,
    stress: 0, happiness: 0, restStress: 0, restHappiness: 0, scored: false, concerns: [], views: [],
  };
  const path: Run = { scenes: [], steps: [] };
  function day(date: number, data: Partial<Step>) {
    const step: Step = {
      actor: "b", day: date, stress: 0, happiness: 0, through: null, burden: 0,
      response: "", shift: 0, changed: false, crossing: false, ...data,
    };
    path.steps.push(step);
    recordExchanges(reader, path, step);
    recordDemand(reader, path, step, study);
    return step;
  }
  function help(date: number, request: string, sender = "a") {
    day(date - 2, { inbox: [{ request, sender, sent: date - 3, text: "Comparison", question: "Check?" }] });
    day(date - 1, { answer: { request, sender, kind: "hold", text: "Checking.", why: "Private" } });
  }
  function demand(date = 4, request = "one", stress = 0, happiness = 0, from = "a") {
    help(date, request, from);
    return day(date, {
      stress, happiness, notices: [{ request, from, demand: true, sent: date - 1, text: "Now?" }],
    }).receptions?.find((r) => r.kind === "demand")!;
  }
  return { study, reader, path, demand, help, day };
}

test("Stress and low happiness shift the odds continuously with the same private draw", () => {
  const read = (stress: number, happiness = 0) => fixture().demand(4, "one", stress, happiness).estimate!;
  const rest = read(0);
  assert.equal(rest.need, 0);
  assert.equal(rest.doubt, 0.05);
  for (let stress = 1; stress <= 80; stress++) {
    const estimate = read(stress);
    assert.equal(estimate.draw, rest.draw);
    assert.ok(Math.abs(estimate.doubt - rest.doubt - (0.6 * stress) / 80) < 1e-12);
  }
  assert.deepEqual(read(32, -10), read(40));
  assert.equal(fixture().demand().reading, "open");
  assert.equal(fixture().demand(4, "one", 80).reading, "doubted");
});

test("Only distinct earlier demands contribute to pressure, even if the first reading stayed open", () => {
  for (const fade of [true, false]) {
    const { demand, day } = fixture(0, { fade });
    demand();
    const duplicate = day(5, { notices: [{ request: "one", from: "a", sent: 3, demand: true, text: "Now?" }] });
    assert.equal(duplicate.receptions, undefined);
    assert.equal(demand(18, "two").estimate!.repeated, fade ? 0.25 : 0.5);
    const third = demand(32, "three").estimate!;
    assert.equal(third.repeated, fade ? 1 - 0.875 * 0.75 : 0.75);
    assert.equal(third.doubt, 0.05 + 0.2 * third.repeated);
  }
});

test("A partner's private state, a different sender and future receipts cannot change this reading", () => {
  const { path, demand } = fixture();
  demand(4, "elsewhere", 80, 0, "c");
  demand(20, "later", 80);
  path.steps.push({ ...path.steps[2], actor: "a", stress: 100, response: "Private" });
  assert.deepEqual(demand(10), fixture().demand(10));
});

test("First-hand evidence permits a supportive reading without inventing a rating", () => {
  const { day, demand, reader, path, study } = fixture(2);
  day(2, { answer: { request: "old", sender: "a", kind: "ask", text: "Example?", why: "Private" } });
  day(3, {});
  day(4, {});
  day(5, { inbox: [{ sender: "a", sent: 4, request: "example", inReplyTo: "old", text: "Example", question: "" }] });
  const entry = demand(9);
  assert.equal(entry.trust, null);
  assert.equal(entry.estimate!.need, 0.98);
  assert.equal(entry.reading, "needed");
  assert.equal(demandEffect(path, reader.id, "a", 23, study), 0.5);
});

test("Only an accepted later repair clears the earlier exposure from future estimates", () => {
  for (const stress of [0, 60]) {
    const { demand, day, help } = fixture(1);
    assert.equal(demand().reading, "doubted");
    help(8, "two");
    day(9, { stress, notices: [{ request: "two", from: "a", gentle: true, sent: 8, text: "Still possible?" }] });
    assert.equal(demand(18, "three").estimate!.repeated, stress ? 0.25 : 0);
  }
});

test("Only the two later paired updates change streams, sharing draws across controls", () => {
  const { path, study, demand } = fixture();
  // Known fixture vectors from the frozen channel, index, reader, sender and request.
  assert.equal(demand(4, "one", 80).estimate!.draw, 0.2631989169902411);
  function pick(request: string, applyPressure: boolean, response = study, sender = "a") {
    const answer = { sender, request, kind: "hold" as const, text: "Check", why: "Private" };
    return communicationDecision(path, { actor: "b", day: 18, answer }, "calendar", {
      habits: new Map([["b", "check_first"]]), response, applyPressure,
    })!.communication;
  }
  const on = pick("two", true), off = pick("two", false);
  assert.deepEqual(on, { ...off, slots: 1.5 });
  assert.equal(off.draw, 0.7477025781499442);
  assert.equal(pick("three", true).draw, 0.5894202700439628);
  const legacy = fixture(0, { graded: undefined });
  assert.equal("estimate" in legacy.demand(), false);
  for (const [request, sender] of [["one", "a"], ["other", "a"], ["two", "c"]])
    assert.equal(pick(request, false, study, sender).draw, pick(request, false, legacy.study, sender).draw);
});

test("The same relative strain has the same odds across temperaments and identifiers", () => {
  function estimate(rest: number, threshold: number, stress: number, happiness = 10) {
    const f = fixture();
    Object.assign(f.reader, { restStress: rest, threshold, restHappiness: 10 });
    return f.demand(4, "one", stress, happiness).estimate!;
  }
  assert.deepEqual(estimate(0, 80, 40), estimate(-20, 40, 10));
  assert.deepEqual(estimate(0, 80, 40, 0), estimate(20, 60, 40, 0));
  assert.ok(estimate(0, 80, 40).doubt < estimate(0, 50, 40).doubt);
  const original = new GradedSample(0, "b", "a", "two", "three");
  const different = new GradedSample(0, "y", "z", "other", "later");
  assert.equal(different.update("b", "a", "two"), undefined);
  assert.notEqual(different.reading("y", "z", "one"), original.reading("b", "a", "one"));
});
