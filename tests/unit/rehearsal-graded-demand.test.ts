import assert from "node:assert/strict";
import test from "node:test";
import { apologyChoices } from "../../lib/rehearsal/apology";
import { communicationDecision } from "../../lib/rehearsal/communication";
import { demandEffect, recordDemand, type DemandStudy } from "../../lib/rehearsal/demand";
import { recordExchanges } from "../../lib/rehearsal/exchange-memory";
import { repairChance } from "../../lib/rehearsal/graded-demand";
import { GradedSample } from "../../lib/rehearsal/graded-sample";
import type { Actor, Run, Step } from "../../lib/rehearsal/types";

function fixture(index = 0, flags: Partial<DemandStudy> = {}) {
  const study: DemandStudy = {
    personal: true, fade: true, repair: true, repairRule: "repair-v1",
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

test("Only accepted repair clears the earlier pressure, starting on the following day", () => {
  const outcomes = new Set<boolean>();
  for (let i = 0; i < 64; i++) {
    const { demand, day, help, path, study } = fixture(i);
    if (demand(4, "one", 80).reading !== "doubted") continue;
    help(8, "two");
    const note = { request: "two", from: "a", gentle: true, sent: 8, text: "Still possible?" };
    const r = day(9, { notices: [note] }).receptions?.[0];
    assert.ok(r?.kind === "gentle" && r.repair);
    assert.equal(r.repair.original, "one");
    assert.equal(r.accepted, r.repair.draw < r.repair.chance);
    outcomes.add(r.accepted);
    assert.equal(demandEffect(path, "b", "a", 9, study), -(2 ** (-5 / 14)));
    assert.equal(demandEffect(path, "b", "a", 10, study), r.accepted ? 0 : -(2 ** (-6 / 14)));
    assert.equal(day(10, { notices: [note] }).receptions, undefined);
    assert.equal(demand(18, "three").estimate!.repeated, r.accepted ? 0 : 0.25);
  }
  assert.deepEqual(outcomes, new Set([true, false]));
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
  const legacy = fixture(0, { graded: undefined, repairRule: undefined });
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

test("Repair changes gradually across the old strain and trust boundaries", () => {
  for (const kind of ["ack", "gentle", "apology"] as const) {
    const chance = (alert: number, trust: number | null = null) => repairChance(kind, alert, trust);
    assert.ok(chance(1, 0) > 0 && chance(0, 100) < 1);
    assert.equal(chance(0.4, null), chance(0.4, 50));
    for (let i = 1; i <= 100; i++) {
      assert.ok(Math.abs(chance((i - 1) / 100) - chance(i / 100) - 0.003) < 1e-12);
      assert.ok(Math.abs(chance(0.4, i) - chance(0.4, i - 1) - 0.002) < 1e-12);
    }
    assert.throws(() => chance(-0.1));
    assert.throws(() => chance(1.01));
    assert.throws(() => chance(0, NaN));
    assert.throws(() => chance(0.5, 101));
  }
});

function overture(kind: "ack" | "gentle" | "apology", stress = 40, trust?: number) {
  const { demand, day, reader, path, help } = fixture(0);
  if (trust !== undefined) reader.views.push({ partner: "a", trust });
  assert.equal(demand(4, "one", 80).reading, "doubted");
  if (kind === "ack") {
    day(6, { dispatch: { request: "two", recipient: "a", kind: "share", text: "Check?", why: "" } });
    day(7, {});
  } else help(8, "two");
  day(8, {});
  path.steps.push({ ...path.steps[0], actor: "a", stress: 100, happiness: -100, response: "Private" });
  const base = { request: "two", from: "a", sent: 8, text: "Words alone never prove an apology." };
  const received = day(9, kind === "ack"
    ? { stress, feedback: [{ ...base, kind }] }
    : { stress, notices: [{ ...base, gentle: true,
        ...(kind === "apology" && { apologyFor: { request: "one", sent: 3 } }),
      }] });
  const r = received.receptions?.[0];
  assert.ok(r && r.kind === kind && r.repair);
  assert.equal(r.trust, trust ?? null);
  assert.equal(r.repair.chance, repairChance(kind, stress / 80, r.trust));
  assert.doesNotMatch(JSON.stringify(received.notices ?? received.feedback), /trust|alert|chance|draw|accepted/);
  return r.repair;
}

test("The same repair draw compares three delivered acts fairly, independent of trust and mood", () => {
  const ack = overture("ack"), gentle = overture("gentle"), apology = overture("apology");
  assert.deepEqual([ack.chance, gentle.chance, apology.chance], [0.3, 0.5, 0.7]);
  assert.equal(ack.draw, gentle.draw);
  assert.equal(gentle.draw, apology.draw);
  assert.equal(apology.draw, overture("apology", 70, 25).draw);
  const sample = new GradedSample(0, "b", "a", "two", "three");
  assert.equal(ack.draw, sample.repair("b", "a", "one", "two"));
  assert.notEqual(ack.draw, sample.reading("b", "a", "two"));
  assert.notEqual(ack.draw, sample.update("b", "a", "two"));
  assert.notEqual(ack.draw, sample.repair("a", "b", "one", "two"));
  assert.throws(() => sample.repair("b", "a", "one", "one"));
});

test("Misaddressed, stale, missing and simultaneous overtures cannot erase a new demand", () => {
  for (const link of [{ request: "one", sent: 2 }, { request: "other", sent: 3 },
    { request: "one", sent: 3, wrongPartner: true }]) {
    const { demand, day, help } = fixture(0);
    demand(4, "one", 80);
    const from = link.wrongPartner ? "c" : "a";
    help(8, "two", from);
    const note = { request: "two", from, gentle: true, sent: 8, text: "Sorry", apologyFor: link };
    assert.equal(day(9, { notices: [note] }).receptions, undefined);
  }
  const base = { request: "two", from: "a", gentle: true, sent: 8, text: "Sorry",
    apologyFor: { request: "one", sent: 3 } };
  for (const repair of [true, false]) {
    const f = fixture(0, { repair });
    f.demand(4, "one", 80);
    f.help(8, "two");
    const result = f.day(9, { notices: repair ? [] : [base] });
    if (repair) assert.equal(result.receptions, undefined);
    else {
      const event = result.receptions?.[0];
      assert.ok(event?.kind === "apology" && event.repair?.suppressed);
      assert.equal(event.accepted, false);
    }
    assert.ok(demandEffect(f.path, "b", "a", 10, f.study) < 0);
  }
  const f = fixture(0);
  f.demand(4, "one", 80);
  f.help(8, "two");
  const later = { from: "a", request: "two", demand: true, sent: 8, text: "Today?" };
  const result = f.day(9, { notices: [base, later] });
  assert.deepEqual(result.receptions?.map(r => r.kind), ["demand"]);
});

test("The frozen graded comparison retains its historical cutoff without a repair draw", () => {
  for (const stress of [0, 60]) {
    const { demand, day, help } = fixture(1, { repairRule: undefined });
    assert.equal(demand().reading, "doubted");
    help(8, "two");
    const message = { request: "two", from: "a", gentle: true, sent: 8, text: "Still possible?" };
    const event = day(9, { stress, notices: [message] }).receptions?.[0];
    assert.ok(event?.kind === "gentle" && !event.repair);
    assert.equal(demand(18, "three").estimate!.repeated, stress ? 0.25 : 0);
  }
  assert.throws(() => fixture(1, { graded: undefined }).demand(), /Missing graded repair sample/);
});

test("Suppressing acceptance preserves the reader's evidence, eligibility and draw", () => {
  function receive(repair: boolean) {
    const f = fixture(0, { repair });
    f.demand(4, "one", 80);
    f.help(8, "two");
    const notice = { request: "two", from: "a", gentle: true, sent: 8, text: "Sorry",
      apologyFor: { request: "one", sent: 3 } };
    const r = f.day(9, { notices: [notice] }).receptions?.[0];
    assert.ok(r?.kind === "apology" && r.repair);
    return r;
  }
  const on = receive(true);
  assert.deepEqual(receive(false), { ...on, accepted: false, repair: { ...on.repair, suppressed: true } });
});

const sender = { actor: "a", situation: "s", prior: { wait: 0, verify: 0.22, confront: -1 } };
const opening = { seed: "test", subject: "initial", situation: "s", policies: [sender] };
const priority = { actor: "a", source: "x", serves: "candor" as const, day: 1, weight: 60 };
const demand = {
  actor: "a", partner: "b", request: "1", sent: 5, dispatched: 2,
  kind: "demand" as const, concern: "topic", subject: "initial", alert: 1,
};
const later = { ...demand, request: "2", sent: 10, dispatched: 7, kind: "gentle" as const, subject: "new" };
const another = { ...later, request: "3", dispatched: 11, sent: 13 };
const last = { ...later, request: "4", dispatched: 14, sent: 16 };

test("The same actor, partner and concern can revisit a declined apology on one later distinct question", () => {
  const decide = apologyChoices(opening, [priority]);
  assert.equal(decide(later), undefined);
  decide(demand);
  for (const change of [{ actor: "z" }, { partner: "c" }, { concern: "other" }, { request: "1" }, { dispatched: 5 }])
    assert.equal(decide({ ...later, ...change }), undefined);
  const attempt = decide(later);
  assert.deepEqual(attempt?.earlier, { request: "1", sent: 5 });
  assert.equal(attempt?.chosen, "verify");
  assert.equal(attempt?.reconsidered, false);
  assert.equal(decide({ ...later, sent: 11, alert: 0 }), undefined);
  assert.equal(decide({ ...later, request: "other", alert: 0 }), undefined);
  const reflection = decide({ ...another, alert: 0 });
  assert.equal(reflection?.reconsidered, true);
  assert.equal(reflection?.chosen, "apologize");
  assert.equal(decide(last), undefined);

  const stillStrained = apologyChoices(opening, [priority]);
  stillStrained(demand);
  assert.equal(stillStrained(later)?.apologize, false);
  assert.equal(stillStrained(another)?.apologize, false);
  assert.equal(stillStrained({ ...last, alert: 0 }), undefined);

  const alreadySent = apologyChoices(opening, [priority]);
  alreadySent(demand);
  assert.equal(alreadySent({ ...later, alert: 0 })?.apologize, true);
  assert.equal(alreadySent({ ...another, alert: 0 }), undefined);
});

test("Candor and the sender's own strain determine the apology score, independent of confrontation", () => {
  function choose(alert: number, confront?: number) {
    const person = { ...sender, prior: { ...sender.prior, confront } };
    const decide = apologyChoices({ ...opening, policies: [person] }, [
      priority,
      { ...priority, source: "lower", weight: 40 },
      { ...priority, source: "rush", serves: "timeliness", weight: 100 },
      { ...priority, source: "reader", actor: "b", weight: 100 },
      { ...priority, source: "too late", day: later.sent, weight: 100 },
    ]);
    decide(demand);
    return decide({ ...later, alert })!;
  }
  const calm = choose(0);
  assert.equal(calm.apologize, true);
  assert.equal(calm.value, 0.3);
  assert.equal(calm.source, "x");
  assert.equal(calm.wait, 0);
  assert.equal(calm.verify, 0.22);
  for (const alert of [0, 0.25, 0.5, 0.75, 1]) {
    const current = choose(alert);
    assert.deepEqual(choose(alert, 1), current);
    assert.deepEqual(choose(alert, -1), current);
    assert.equal(current.draw, calm.draw);
    assert.equal(current.value, 0.15 + 0.15 * (1 - 2 * alert));
  }
  assert.equal(choose(1).apologize, false);
  assert.throws(() => choose(NaN), /Invalid apology/);
  assert.throws(() => choose(1.01), /Invalid apology/);
});

test("Evidence favors verification, and incomplete or ambiguous inputs cannot invent candor", () => {
  const evidence = { ...priority, serves: "evidence" as const, source: "check", weight: 80 };
  const decide = apologyChoices(opening, [priority, evidence, { ...evidence, source: "earlier", weight: 20 }]);
  decide(demand);
  const attempt = decide({ ...later, alert: 0 })!;
  assert.equal(attempt.evidence, "check");
  assert.equal(attempt.verify, 0.22 + 80 / 400);
  assert.equal(attempt.chosen, "verify");
  const missing = apologyChoices(opening, [evidence, { ...priority, day: later.sent }]);
  missing(demand);
  assert.equal(missing(later), undefined);
  const ambiguous = apologyChoices({ ...opening, policies: [sender, sender] }, [priority]);
  ambiguous(demand);
  assert.throws(() => ambiguous(later), /Ambiguous/);
  const duplicate = apologyChoices(opening, [priority, priority]);
  duplicate(demand);
  assert.throws(() => duplicate(later), /Invalid priority/);
});

test("An apology tie uses its own reproducible stream with the existing exploration rate", () => {
  const person = { ...sender, prior: { wait: 0.15, verify: 0.15 } };
  const seen = new Set<string>();
  let explored = 0;
  for (let i = 0; i < 128; i++) {
    function run() {
      const decide = apologyChoices({ ...opening, seed: "tie-" + i, policies: [person] }, [priority]);
      decide(demand);
      return decide({ ...later, alert: 0.5 })!;
    }
    const choice = run();
    assert.deepEqual(choice, run());
    assert.equal(choice.explore, choice.draw < 0.05);
    assert.equal(choice.apologize, choice.chosen === "apologize");
    if (choice.explore) explored++;
    else seen.add(choice.chosen);
  }
  assert.ok(explored > 0);
  assert.deepEqual(seen, new Set(["apologize", "wait", "verify"]));
});
