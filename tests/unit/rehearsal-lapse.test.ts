import assert from "node:assert/strict";
import test from "node:test";
import { enact } from "../../lib/rehearsal/aftermath";
import { decisionBook } from "../../lib/rehearsal/decision";
import { lapseChance, stressMistake } from "../../lib/rehearsal/lapse";
import { probe, type Values } from "../../lib/rehearsal/learning";
import type { Actor, Exposure, Seed, Step } from "../../lib/rehearsal/types";

function choose(values: Values = { verify: 0.25, confront: 0.18, wait: 0 }) {
  return probe({ id: "decision", actor: "sender", day: 5, situation: "context" }, "original", values, []);
}

test("A stable pressure draw makes an approaching threshold matter without changing preferences", () => {
  assert.equal(lapseChance(36, 0, 60), 0);
  assert.equal(lapseChance(48, 0, 60), 0.03);
  assert.equal(lapseChance(48, 30, 60), 0);
  assert.equal(lapseChance(60, 0, 60), 0.06);
  assert.equal(lapseChance(100, 0, 60), 0.1);
  assert.equal(lapseChance(100, 0, 100), 0.06);
  assert.equal(lapseChance(59, 60, 60), 0);
  const choice = choose(),
    original = structuredClone(choice);
  let anxious = 0,
    peak = 0;
  for (let i = 0; i < 2000; i++) {
    const low = stressMistake(choice, String(i), 48, 0, 60);
    const high = stressMistake(choice, String(i), 100, 0, 60);
    if (high) peak++;
    if (!low) continue;
    anxious++;
    assert.equal(low.taken, "confront");
    assert.equal(low.preferred, "verify");
    assert.ok(low.draw < low.chance);
    assert.equal(low.draw, high?.draw);
    assert.deepEqual(low, stressMistake(choice, String(i), 48, 0, 60));
  }
  assert.ok(anxious > 25 && anxious < 100);
  assert.ok(peak > 140 && peak < 260);
  assert.deepEqual(choice, original);
});

test("Exploration, a tie, negative alternatives or a sole feasible action leave no pressure mistake", () => {
  for (const c of [
    { ...choose(), explore: true },
    choose({ verify: 0.25, wait: 0.25 }),
    choose({ verify: 0.25, wait: -0.1 }),
    choose({ wait: 0 }),
  ]) {
    for (let i = 0; i < 100; i++) assert.equal(stressMistake(c, String(i), 100, 0, 60), undefined);
  }
});

function fixture(): Seed {
  const person = (id: string): Actor => ({
    id,
    name: id,
    role: "supporting",
    threshold: 60,
    scored: false,
    stress: id === "reader" ? 55 : 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    rate: 0,
    views: [],
    concerns: [
      {
        id,
        title: "Missed warning",
        test: "An independent review confirms the result.",
        kind: "Fear",
        intensity: 60,
        fade: 0,
      },
    ],
  });
  const date = "2026-01-01";
  const report = (actor: string, day: number): Exposure => ({
    actor,
    day,
    coverage: true,
    through: date,
    surveys: [],
    cues: [
      {
        id: "report-1",
        subject: "topic",
        title: "Monitoring",
        date,
        concern: actor,
        type: "Report",
        reason: "lead",
        angle: "evaluation",
        effect: "uncertain",
        stress: 0,
        happiness: 0,
      },
    ],
  });
  return {
    day: 1,
    today: "2026-01-30",
    anchor: date,
    actors: [person("reader"), person("partner")],
    regions: [],
    exposures: [report("reader", 2), report("partner", 1)],
    experience: {
      seed: "fixture",
      subject: "report-1",
      situation: "test",
      trace: [],
      policies: [
        { actor: "reader", situation: "test", prior: { verify: 0.25, confront: 0.2, conceal: 0.1, wait: 0 } },
        { actor: "partner", situation: "test", prior: { verify: 1, wait: 0 } },
      ],
    },
  };
}

test("An off switch, missing contact, reader-only constraints and a revisit all remain authoritative", () => {
  const seed = fixture();
  const fact = { actor: "reader", day: 2, concern: "reader", id: "x", subject: "report-1" };
  const path = { steps: [], scenes: [] };
  let switches = 0;
  for (let i = 0; i < 160; i++) {
    const step = (): Step => ({
      day: 7,
      actor: "reader",
      stress: 55,
      happiness: 0,
      through: null,
      burden: 0,
      response: "",
      shift: 0,
      changed: false,
      crossing: false,
    });
    const book = decisionBook({ ...seed, mistakeSeed: String(i), emotionalFeedback: true }, true);
    book.receive(fact);
    const closed = step();
    const pick = book.decide(path, closed, fact);
    assert.ok(["verify", "conceal", "wait"].includes(pick.action));
    if (closed.mistake) switches++;
    const answer = book.decide(path, step(), fact, "partner", true);
    assert.equal(answer.values.conceal, undefined);
    assert.ok(answer.action !== "conceal" && answer.action !== "escalate");
    const follow = step();
    book.decide(path, follow, fact, "partner", false, true, true);
    assert.equal(follow.mistake, undefined);
    const baseline = decisionBook({ ...seed, mistakeSeed: String(i) }, true);
    baseline.receive(fact);
    const control = step();
    baseline.decide(path, control, fact);
    assert.equal(control.mistake, undefined);
  }
  assert.ok(switches > 0);
});

test("A pressured dispatch follows the normal private delivery and consequence routes", () => {
  const seed = fixture();
  const ordinary = enact(seed).path;
  assert.equal(ordinary.steps.find((s) => s.dispatch)?.dispatch?.kind, "share");
  let count = 0;
  for (let i = 0; i < 128; i++) {
    const run = { ...seed, emotionalFeedback: true, mistakeSeed: String(i) };
    const { path, observations } = enact(run);
    const send = path.steps.find((s) => s.dispatch)!;
    if (!send.mistake) continue;
    count++;
    assert.equal(send.mistake.taken, "confront");
    assert.equal(send.dispatch?.kind, "challenge");
    assert.ok(send.dispatch?.why.includes(send.mistake.why));
    const letter = path.steps.find((s) => s.inbox);
    assert.equal(letter?.day, send.day + 1);
    assert.equal(letter?.actor, "partner");
    assert.match(letter!.inbox![0].text, /challenged/);
    assert.doesNotMatch(JSON.stringify(letter!.inbox), /preferred|stress|draw|Pressure|0\.25/i);
    const event = observations.find((o) => o.receipt.actor === "reader");
    assert.equal(event?.receipt.kind, "silence");
    assert.equal(event?.action.pick.action, "confront");
    assert.equal(event?.action.pick.values.verify, 0.25);
    assert.deepEqual(path, enact(run).path);
  }
  assert.ok(count > 0 && count < 24);
});

function follow(seed: Seed) {
  const fact = { actor: "reader", day: 2, concern: "reader", id: "x", subject: "report-1" };
  const book = decisionBook(seed, true);
  book.receive(fact);
  return (urgency: number, day = 7, recipient: string | undefined = "partner", revisit = true) => {
    const step: Step = {
      day,
      actor: "reader",
      stress: 30,
      happiness: 0,
      through: null,
      burden: 0,
      response: "",
      shift: 0,
      changed: false,
      crossing: false,
    };
    const pick = book.decide({ steps: [], scenes: [] }, step, fact, recipient, false, true, revisit, urgency);
    assert.equal(step.mistake, undefined);
    return pick;
  };
}

test("Anxiety can make pressing for an answer preferable for this follow-up only", () => {
  const choose = follow({ ...fixture(), emotionalFeedback: true });
  const original = choose(0);
  assert.equal(original.action, "verify");
  assert.deepEqual(choose(0.4), original);
  const urgent = choose(0.8);
  assert.equal(urgent.action, "confront");
  assert.deepEqual(urgent.values, original.values);
  assert.match(urgent.why, /cost of waiting temporarily added 0.200/);
  assert.deepEqual(choose(0), original);
  // Exactly equal at .50 urgency. These two seeded opportunities have
  // the opposite ranking of the tied alternatives.
  assert.equal(choose(0.5, 7).action, "verify");
  assert.equal(choose(0.5, 8).action, "confront");
  assert.deepEqual(choose(1, 16), choose(0, 16));
  assert.match(choose(1, 16).why, /seeded exploration/);
  assert.deepEqual(choose(1, 7, "partner", false), choose(0, 7, "partner", false));
  assert.deepEqual(choose(1, 7, ""), choose(0, 7, ""));
  assert.deepEqual(choose(Number.NaN), original);
});

test("Urgency cannot activate an aversion, an unavailable confrontation or more than a .30 adjustment", () => {
  const seed = fixture();
  assert.deepEqual(follow(seed)(1), follow(seed)(0));
  seed.emotionalFeedback = true;
  const prior = seed.experience!.policies[0].prior;
  prior.confront = -0.01;
  assert.deepEqual(follow(seed)(1), follow(seed)(0));
  delete prior.confront;
  assert.deepEqual(follow(seed)(1), follow(seed)(0));
  prior.confront = 0;
  assert.equal(follow(seed)(1).action, "confront");
  prior.verify = 0.31;
  const capped = follow(seed)(2);
  assert.equal(capped.action, "verify");
  assert.match(capped.why, /temporarily added 0.300/);
  assert.deepEqual(capped, follow(seed)(1));
});
