import assert from "node:assert/strict";
import test from "node:test";
import { allowedMoves, observerInputs, observerPairs } from "../../lib/characters/reasoning-pairs";
import type { ReasoningEncounter, ReasoningPerson, ReasoningSide } from "../../lib/characters/reasoning-types";

function person(id: string): ReasoningPerson {
  return {
    project: "film", id, name: "Guest " + id, revision: 2, stress: 0,
    rules: ["Knock first", "Check the sign", "Ask for a second opinion", "Lock up", "Private rule " + id],
    knowledge: { knows: "Fact " + id, suspects: "Hunch " + id, misbeliefs: "", conceals: "", unknown: "" },
  };
}
const cast = [person("a"), person("b"), person("c")];
const side = (id: string): ReasoningSide => ({
  id, revision: 2, standing: "peer", outlook: "guarded",
  reading: "Prior " + id, history: "Memory " + id, aim: "Want " + id,
});
const meet = (a = "a", b = "b"): ReasoningEncounter => ({
  project: "film", witnessed: "The lights went out.", signal: "ambiguous", sides: [side(a), side(b)],
});

test("Only common evidence and the partner’s name cross directions", () => {
  const encounter = meet();
  const [a, b] = observerInputs(cast, encounter);
  assert.equal(a.partnerName, "Guest b");
  assert.equal(a.history, "Memory a");
  assert.equal(a.witnessed, b.witnessed);
  assert.doesNotMatch(JSON.stringify(a), /Private rule b|Fact b|Hunch b|Prior b|Memory b|Want b/);
  assert.doesNotMatch(JSON.stringify(b), /Private rule a|Fact a|Hunch a|Prior a|Memory a|Want a/);

  const changed = structuredClone(cast);
  changed[1].stress = 99;
  changed[1].rules[0] = "Count the windows";
  changed[1].knowledge = { knows: "New fact", suspects: "New suspicion", misbeliefs: "Error", conceals: "Secret", unknown: "Correction" };
  encounter.sides[1] = { ...side("b"), reading: "New belief", history: "New memory", aim: "Go home", standing: "authority" };
  const [same, different] = observerInputs(changed, encounter);
  assert.deepEqual(same, a);
  assert.notDeepEqual(different, b);
  assert.equal(different.nextOutlook, "strained");
  assert.doesNotMatch(JSON.stringify(different), /Secret|Correction|Error/);
  assert.equal(different.self.knowledge.suspects, "New suspicion");
  assert.deepEqual(observerInputs(changed, { ...encounter, sides: [encounter.sides[1], encounter.sides[0]] }), [different, same]);
});

test("Standing is directional and does not transfer to another encounter", () => {
  const first = meet(), second = meet("a", "c");
  first.sides[0].standing = "authority";
  second.sides[0].standing = "shared";
  second.sides[1].standing = "independent";
  const [[lead, peer], [shared, solo]] = observerPairs(cast, [first, second]);
  assert.ok(lead.allowed.includes("decide"));
  assert.ok(peer.allowed.includes("challenge") && peer.allowed.includes("test"));
  assert.ok(shared.allowed.includes("plan") && shared.allowed.includes("pursue"));
  assert.ok(solo.allowed.includes("pursue") && !solo.allowed.includes("plan"));
  for (const input of [peer, shared, solo]) assert.ok(!input.allowed.includes("decide"));
  lead.allowed.length = 0;
  assert.ok(allowedMoves("authority").includes("decide"));
  assert.throws(() => allowedMoves("constructor" as never));
});

test("All 66 pairings of twelve people can be compared without a fixed lead or shared memory", () => {
  const roster = Array.from({ length: 12 }, (_, i) => person(String(i)));
  const encounters = roster.flatMap((a, i) => roster.slice(i+1).map(b => {
    const event = meet(a.id, b.id);
    event.witnessed = a.id + " saw " + b.id;
    event.sides[0].history = "Only with " + b.id;
    return event;
  }));
  const pairs = observerPairs([...roster].reverse(), encounters);
  assert.equal(pairs.length, 66);
  pairs.forEach(([a,b],i) => {
    assert.equal(a.witnessed, encounters[i].witnessed);
    assert.equal(b.witnessed, a.witnessed);
    assert.equal(a.history, "Only with " + b.self.id);
    assert.equal(b.history, "Memory " + b.self.id);
  });
  pairs[0][0].self.rules[0] = "Edited";
  pairs[0][0].self.knowledge.knows = "Edited";
  assert.deepEqual(pairs[1][0].self, person("0"));
  assert.deepEqual(roster[0], person("0"));
});

test("Outlook moves one step on evidence. Ambiguity requires guardedness and high personal stress", () => {
  function next(signal: ReasoningEncounter["signal"], outlook: ReasoningSide["outlook"], stress: number, history = "") {
    const e = meet();
    e.signal = signal;
    e.sides[0] = { ...side("a"), outlook, history };
    return observerInputs([{ ...person("a"), stress }, person("b")], e)[0].nextOutlook;
  }
  assert.equal(next("kept", "strained", 100), "guarded");
  assert.equal(next("kept", "open", -100), "open");
  assert.equal(next("broken", "open", -100), "guarded");
  assert.equal(next("broken", "strained", 100), "strained");
  assert.equal(next("ambiguous", "open", 100), "open");
  assert.equal(next("ambiguous", "guarded", 59, "They have been reliable."), "guarded");
  assert.equal(next("ambiguous", "guarded", 60), "strained");
  assert.equal(next("ambiguous", "guarded", 60, "They have been reliable."), "strained");
});

test("Require current, unambiguous members from one film and reject stale or malformed scratch choices", () => {
  const wrong = { ...person("a"), project: "other" };
  assert.throws(() => observerInputs(cast, meet("a","a")));
  assert.throws(() => observerInputs([wrong,person("b")], meet()));
  assert.throws(() => observerInputs([...cast,person("b")], meet()));
  assert.deepEqual(observerInputs([wrong,...cast],meet()), observerInputs(cast,meet()));
  assert.throws(() => observerPairs(cast, [meet(), { ...meet(), project: "other" }]));
  for (const bad of [{ revision: 1 }, { stress: 101 }, { stress: NaN }, { rules: [] }]) {
    assert.throws(() => observerInputs([{ ...person("a"), ...bad },person("b")], meet()));
  }
  for (const bad of [{ revision: 3 }, { standing: "constructor" }, { outlook: "eager" }, { aim: "  " },
    { history: "x".repeat(501) }, { reading: "" }]) {
    assert.throws(() => observerInputs(cast, { ...meet(), sides: [side("a"), { ...side("b"), ...bad } as ReasoningSide] }));
  }
  assert.throws(() => observerInputs(cast, { ...meet(), signal: "forced" as never }));
  assert.throws(() => observerInputs(cast, { ...meet(), witnessed: "x".repeat(501) }));
  assert.doesNotThrow(() => observerInputs(cast, { ...meet(), witnessed: "🎵".repeat(500) }));
});
