import test from "node:test";
import assert from "node:assert/strict";
import { storyChoices } from "../../lib/rehearsal/choices";
import { run } from "../../lib/rehearsal/engine";
import type { Actor, Cue, Seed, Run } from "../../lib/rehearsal/types";

function actor(id: string, title: string, kind: "Fear" | "Aspiration" = "Fear"): Actor {
  return {
    id,
    name: id,
    role: "supporting",
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    rate: 100,
    threshold: 60,
    scored: false,
    views: [],
    concerns: [{ id, title, test: "Find an independent answer.", kind, intensity: 75, fade: 0 }],
  };
}
function setup(...actors: Actor[]): Seed {
  return { day: 1, anchor: "2026-12-01", today: "2026-12-19", actors, regions: ["US", "EU"], exposures: [] };
}
function expose(seed: Seed, a: Actor, day: number, changes: Partial<Cue>) {
  const date = "2026-12-" + String(day).padStart(2, "0");
  const cue: Cue = {
    id: "m" + day,
    subject: "contract",
    date,
    recorded: date,
    reason: "Private opinion",
    movement: 6,
    type: "Market",
    title: "Will the review go ahead?",
    effect: "raise",
    concern: a.id,
    stress: 0,
    happiness: 0,
    ...changes,
  };
  seed.exposures.push({ actor: a.id, day, through: date, coverage: false, cues: [cue], surveys: [] });
}
const at = (r: Run, id: string, day: number) => r.steps.find((s) => s.actor === id && s.day === day)!;

test("A named source and an independent investigator start alike, then collide without a headline", () => {
  const a = actor("Ana", "Could trusting Ben lead to naming the wrong person?");
  a.concerns[0].test = "Give viewers a reason for withholding attribution.";
  a.concerns[0].fade = 3;
  const b = actor("Ben", "What harm did the release cause?");
  const seed = setup(a, b),
    trial = run(seed);
  assert.equal(at(trial, "Ana", 3).goal?.tactic, "verify");
  assert.equal(at(trial, "Ana", 4).goal?.started, 1);
  assert.equal(at(trial, "Ana", 4).goal?.tactic, "consult");
  assert.equal(at(trial, "Ben", 4).goal?.tactic, "verify");
  assert.equal(at(trial, "Ben", 8).goal?.tactic, "consult");
  assert.equal(at(trial, "Ana", 26).turn?.kind, "release");
  assert(!at(trial, "Ana", 26).goal);
  const decisions = storyChoices(trial, seed.actors).shortlist;
  assert.equal(decisions.length, 1);
  assert.equal(decisions[0].day, 4);
  assert.match(decisions[0].question, /Ana.*Ben.*second source/);
  assert.deepEqual(run(setup(b, a)), trial);
});

test("A longer name does not create a second partner and a stalled aspiration finds its own next step", () => {
  const a = actor("Ava", "Ask Lee Park to set a date", "Aspiration");
  const seed = setup(a, actor("Lee", "No"), actor("Lee Park", "Wait"));
  const trial = run(seed);
  assert.deepEqual(at(trial, "Ava", 1).goal?.partners, ["Lee Park"]);
  assert(trial.scenes.every((s) => s.left !== "Lee" && s.right !== "Lee"));
  const alone = run(setup(a));
  assert.equal(alone.steps[7].goal?.started, 1);
  assert.equal(alone.steps[7].goal?.tactic, "verify");
  assert.equal(alone.steps[7].goal?.task, alone.steps.at(-1)?.goal?.task);
  assert.equal(alone.scenes.length, 0);
});

test("One unexpected answer changes the next move, without importing the other person's motive", () => {
  const a = actor("Ada", "Ask Nico for a test", "Aspiration");
  const b = actor("Nico", "Protect a confidential source");
  a.concerns[0].test = "Agree on a result that would change both minds.";
  const trial = run(setup(a, b));
  assert.match(trial.scenes[0].question, /before the test/);
  const first = trial.scenes[0].readings[0];
  assert.equal(first.expected, "press");
  assert.equal(first.observed, "verify");
  assert.equal(first.nextExpected, trial.scenes[1].readings[0].expected);
  assert.equal(at(trial, "Ada", 2).turn?.kind, "respond");
  assert.equal(at(trial, "Ada", 2).goal?.responseTo?.target, "Nico");
  assert.equal(at(trial, "Ada", 3).goal?.tactic, "consult");
  assert(!JSON.stringify(trial.steps.filter((s) => s.actor === "Ada")).includes("confidential"));
  assert.equal(storyChoices(trial, [a, b]).shortlist.length, 1);
});

test("Memory can change a plan but never revises its earlier day or repeats a source", () => {
  const a = actor("Nia", "Will oversight hold?");
  const seed = setup(a);
  expose(seed, a, 1, {});
  const original = run(seed);
  expose(seed, a, 3, { effect: "lower" });
  expose(seed, a, 4, { effect: "raise", id: "m3" });
  const r = run(seed);
  assert.deepEqual(r.steps.slice(0, 2), original.steps.slice(0, 2));
  assert.equal(r.steps[2].recalled?.first, r.steps[0].impression);
  assert.equal(r.steps[2].goal?.tactic, "verify");
  assert.equal(r.steps[2].turn?.kind, "reconsider");
  assert(!r.steps[3].cue);
  assert(!r.steps[3].recalled);
});

test("A private conflict between active objectives gives one choice, and going back is a follow-up", () => {
  const a = actor("Cece", "Find an independent reviewer");
  a.concerns.push({
    ...a.concerns[0],
    id: "second",
    title: "Meet the deadline",
    kind: "Aspiration",
    intensity: 73,
  });
  const seed = setup(a);
  expose(seed, a, 2, { concern: "second" });
  expose(seed, a, 3, { concern: "second", effect: "lower" });
  const r = run(seed);
  assert.equal(r.steps[1].turn?.kind, "redirect");
  const { shortlist } = storyChoices(r, [a]);
  assert.equal(shortlist.length, 1);
  assert.deepEqual(
    shortlist[0].stakes.map((s) => s.aim),
    a.concerns.map((c) => c.title),
  );
  assert.equal(shortlist[0].followUps[0].day, 3);
  assert.equal(r.scenes.length, 0);
});

test("A signal that leaves today’s priority unchanged cannot create a new choice", () => {
  const a = actor("Ada", "Keep the original plan", "Aspiration");
  a.concerns[0].fade = 5;
  a.concerns.push({ ...a.concerns[0], id: "other", title: "Meet the deadline", intensity: 74, fade: 0 });
  const seed = setup(a);
  const baseline = run(seed);
  // Day 2 priority is 70 + 2 for persistence. A half-point move in favor
  // of the old plan raises it to 73, still behind the competing 74.
  expose(seed, a, 2, { movement: 0.5 });
  const r = run(seed);
  assert.equal(r.steps[1].goal?.concern, "other");
  assert.equal(r.steps[1].goal?.concern, baseline.steps[1].goal?.concern);
  assert.equal(r.steps[1].turn?.why, baseline.steps[1].turn?.why);
  assert.equal(storyChoices(r, [a]).shortlist.length, 0);
});

test("A reversal above the breaking point changes the reading but leaves the plan on hold", () => {
  const a = actor("Ada", "Can the lab stay open?");
  a.stress = a.restStress = 80;
  const seed = setup(a);
  expose(seed, a, 1, {});
  expose(seed, a, 2, { effect: "lower" });
  const [first, second] = run(seed).steps;
  assert.equal(first.goal?.tactic, "pause");
  assert.equal(second.recalled?.action, "verify");
  assert.equal(second.goal?.tactic, "pause");
  assert.equal(second.goal?.task, first.goal?.task);
  assert.equal(second.changed, false);
  assert.equal(second.turn, undefined);
});

test("An immaterial shared price movement cannot start a meeting or undo an existing response", () => {
  const a = actor("Lio", "Ask Mae for a date", "Aspiration"),
    b = actor("Mae", "Verify it"),
    c = actor("Ola", "Keep control");
  const seed = setup(a, b, c);
  expose(seed, a, 3, { movement: 0.1 });
  expose(seed, c, 3, { movement: 0.1, effect: "lower" });
  const quiet = { ...seed, exposures: seed.exposures.map((e) => ({ ...e, cues: [] })) };
  assert.deepEqual(run(seed), run(quiet));
});

test("Each side’s own encounter date survives a one-day lag, and future imports stay out even in hindsight", () => {
  const a = actor("Kai", "An audit"),
    b = actor("Sia", "An audit");
  const seed = setup(a, b);
  expose(seed, a, 1, {});
  expose(seed, b, 2, { id: "m1", effect: "lower", date: "2026-12-01", recorded: "2026-12-01" });
  const r = run(seed);
  assert.deepEqual(
    r.scenes.map((s) => s.readings.map((r) => r.sourceDay)),
    [[1, 2]],
  );
  seed.exposures[1].cues[0].recorded = "2026-12-20";
  assert.equal(run(seed, undefined, true).scenes.length, 0);
});

test("Multi-person societal influence is reversible and can create a decision only through a real threshold", () => {
  const a = actor("A", "Family finances"),
    b = actor("B", "Job loss"),
    c = actor("C", "A third concern");
  a.threshold = 7;
  const seed = setup(a, b, c);
  for (const x of [a, b, c])
    for (const day of [2, 3, 4]) {
      const through = "2026-12-0" + day;
      seed.exposures.push({
        actor: x.id,
        day,
        through,
        coverage: false,
        cues: [],
        surveys: [
          { theme: "jobs", region: "EU", date: "2026-12-02", source: "Local", trend: "better" },
          { theme: "wellbeing", region: "US", date: "2026-12-02", source: "Local", trend: "worse" },
        ],
      });
    }
  const base = run(seed);
  const r = run(seed, [
    { actor: a.id, region: "US", theme: "wellbeing", strength: 2 },
    { actor: b.id, region: "EU", theme: "jobs", strength: 1 },
  ]);
  assert.equal(at(r, "A", 4).stress, 7);
  assert.equal(at(r, "B", 4).stress, 4);
  assert.deepEqual(at(r, "C", 4), at(base, "C", 4));
  assert.equal(storyChoices(base, seed.actors).shortlist.length, 0);
  assert.deepEqual(
    storyChoices(r, seed.actors).shortlist.map((s) => [s.actor, s.day]),
    [["A", 2]],
  );
  assert.deepEqual(run(seed), base);
});

test("A workplace confidentiality promise cannot turn into a day together", () => {
  const a = actor("Ana", "Get Ben to promise to keep my work confidential", "Aspiration");
  a.concerns[0].test = "A signed NDA on the design.";
  const b = actor("Ben", "Unclear terms");
  assert.doesNotMatch(run(setup(a, b)).scenes[0].question, /a day together/);
  a.concerns[0].title = "Make a decision about our future that Ben will keep even if work intervenes";
  assert.match(run(setup(a, b)).scenes[0].question, /a day together/);
});

test("A reporter still verifying a named source can choose to omit a name", () => {
  const reporter = actor("The Host", "Am I naming the wrong person on Ben’s word?");
  reporter.concerns[0].test = "Explain the limits of attribution to viewers.";
  const source = actor("Ben", "Could my decision cause harm?");
  const seed = setup(reporter, source);
  expose(seed, source, 1, { type: "Report", effect: "uncertain" });
  const scene = run(seed).scenes[0];
  assert.equal(scene.day, 2);
  assert.equal(scene.question, "Does the Host ask Ben for a second source or leave the name out of the story?");
});
