import assert from "node:assert/strict";
import { test } from "node:test";
import { pressure } from "../../lib/rehearsal/exploration-sources";
import { lapseChance, stressMistake } from "../../lib/rehearsal/lapse";
import { experience, keyOf, scopeOf, type Owner } from "../../lib/rehearsal/route-experience";
import type { World } from "../../lib/rehearsal/route-play";
import type { Move } from "../../lib/rehearsal/route-policy";
import type { Step } from "../../lib/rehearsal/types";

const order: Move[] = ["offer", "ask", "plan", "pause", "pursue"];
const scores = { ask: 0.2, plan: 0.4, offer: 0.2, pause: 0.1, pursue: 0.1 };

function fixture(i: number) {
  const actor = "visitor-" + i;
  const owner: Owner = { actor, partner: "host", kind: "home", concern: "time", role: "initiator" };
  const step: Step = { actor, day: 4, stress: 57, happiness: 0, through: null, burden: 0,
    response: "", shift: 0, changed: false, crossing: false };
  const w: World = {
    seed: { day: 1, anchor: null, today: "2026-01-30", exposures: [], regions: [], emotionalFeedback: true,
      actors: [{ id: actor, name: actor, role: "supporting", concerns: [], views: [], scored: false,
        restStress: 10, threshold: 60, stress: 15, happiness: 0, restHappiness: 0, rate: 0 }] },
    steps: [step], openings: [], objectives: [],
  };
  return { w, step, owner };
}

// Use the native draw as an independent oracle. Never search the registered
// calendars or change the pressure seed to obtain a positive example.
function native({ w, step, owner }: ReturnType<typeof fixture>) {
  const a = w.seed.actors[0];
  const id = keyOf({ ...owner, day: step.day, move: "plan", intensity: 60, committed: false });
  const values = { wait: scores.plan, verify: scores.offer };
  return stressMistake({ id, actor: owner.actor, day: step.day, situation: scopeOf(owner),
    on: "wait", off: "wait", tieOrder: ["wait", "verify"], explore: false, draw: 0,
    before: values, after: values, lessons: [] }, "learning-emergence-v5",
    step.stress, a.restStress, a.threshold);
}

function example() {
  for (let i = 0; i < 512; i++) {
    const f = fixture(i);
    const mistake = native(f);
    if (mistake) return { ...f, mistake };
  }
  throw Error("Expected a synthetic pressure example");
}

test("v5 uses the engine's pressure draw and resolves tied runners in contextual order", () => {
  let slips = 0;
  for (let i = 0; i < 256; i++) {
    const f = fixture(i);
    const { w, step, owner } = f;
    const expected = native(f);
    const actual = pressure(w, step, owner, order, scores, false);
    assert.equal(actual.chance, lapseChance(57, 10, 60));
    assert.equal(actual.runner, "offer");
    assert.equal(actual.lapse, expected ? "offer" : undefined);
    // Same actor, day and scope. Changing the runner must not reroll the draw.
    const other: Move[] = ["ask", "offer", "plan", "pause", "pursue"];
    const alternate = pressure(w, step, owner, other, scores, false);
    assert.equal(alternate.runner, "ask");
    assert.equal(alternate.lapse, expected ? "ask" : undefined);
    if (actual.lapse) slips++;
  }
  assert.ok(slips > 0 && slips < 256);
});

test("an otherwise certain synthetic slip cannot bypass pressure or choice guards", () => {
  const { w, step, owner, mistake } = example();
  const original = structuredClone({ w, order, scores });
  assert.equal(pressure(w, step, owner, order, scores, false).lapse, "offer");
  const blocked = [
    pressure(w, step, owner, order, scores, true),
    pressure(w, { ...step, actor: owner.partner }, owner, order, scores, false),
    pressure(w, { ...step, mistake }, owner, order, scores, false),
    pressure(w, { ...step, stress: 40 }, owner, order, scores, false),
    pressure(w, { ...step, stress: 60 }, owner, order, scores, false),
    pressure(w, { ...step, stress: 100 }, owner, order, scores, false),
    pressure(w, step, owner, order, { ...scores, ask: scores.plan }, false),
    pressure(w, step, owner, ["plan", "test", "ask"], { plan: 0.4, test: 0.3, ask: NaN }, false),
    pressure(w, step, owner, order, { ask: -0.1, offer: -0.2, plan: 0.1, pause: -0.3, pursue: -0.4 }, false),
    pressure({ ...w, seed: { ...w.seed, emotionalFeedback: false } }, step, owner, order, scores, false),
    pressure({ ...w, seed: { ...w.seed, actors: [] } }, step, owner, order, scores, false),
  ];
  for (const pick of blocked) {
    assert.equal(pick.chance, 0);
    assert.equal(pick.lapse, undefined);
  }
  assert.deepEqual({ w, order, scores }, original);
});

test("only the witnessed consequence of the enacted runner earns a later update", () => {
  const { w, step, owner } = example();
  const { lapse } = pressure(w, step, owner, order, scores, false);
  assert.ok(lapse);
  const book = experience(true);
  const act = { ...owner, day: step.day, move: lapse, intensity: 100, committed: false };
  book.record(act);
  assert.equal(book.updates.length, 0);
  const reply = { ...act, actor: owner.partner, partner: owner.actor, role: "responder" as const,
    concern: "date", move: "ask" as const };
  book.record(reply);
  book.observe(act, reply);
  assert.equal(book.updates.length, 1);
  assert.equal(book.updates[0].source, act);
  assert.equal(book.updates[0].source.move, "offer");
  assert.equal(book.updates[0].outcome, "vague");
  assert.ok(book.updates[0].delta < 0);
  assert.deepEqual(book.scores(owner, step.day).evidence, []);
  assert.deepEqual(book.scores(owner, step.day + 1).evidence.map(e => e.source.move), ["offer"]);
});
