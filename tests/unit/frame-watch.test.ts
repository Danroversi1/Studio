import assert from "node:assert/strict";
import test from "node:test";
import { morningBrief, morningPath } from "../../lib/rehearsal/morning";
import { lessonTrail, relationshipCards, watchTimeline } from "../../lib/rehearsal/watch";
import type { Actor, Run, Scene, Seed, Step } from "../../lib/rehearsal/types";
import type { FrameKind, PairPerspective } from "../../lib/rehearsal/frames";

const actor = (id: string): Actor => ({
  id, name: id, role: "supporting", stress: 0, happiness: 0, restStress: 0, restHappiness: 0,
  rate: 0, threshold: 65, scored: false, views: [], concerns: [],
});
const seed: Seed = {
  day: 1, today: "2026-01-01", anchor: null, regions: [], exposures: [],
  actors: ["Ari", "Bo", "Cy", "Dee"].map(actor),
};

function encounter(kind: FrameKind, day = 1): Scene & { perspective: PairPerspective } {
  const work = kind === "research", left = work ? "Ari" : "Cy", right = "Bo";
  return {
    left, right, day, readings: [], thread: work ? 0 : 1, repeat: day > 1,
    question: work ? "Will Ari offer a new test?" : "Will Cy let the train leave?",
    cause: "Director-only context.",
    perspective: {
      kind, gap: work ? 1 : 2, sides: [
        {
          actor: left, partner: right,
          action: work ? "Ari offered a control." : "Cy packed a bag.",
          before: "He will hear me out.", after: work ? "He will hear me out." : "I may travel alone.",
          why: work ? "He listened." : "He paused again after three late arrivals.",
        },
        {
          actor: right, partner: left,
          action: work ? "Bo checked the result." : "Bo hesitated at the door.",
          before: "I have time.", after: work ? "My test is in doubt." : "The train leaves soon.",
          why: work ? "The control contradicted his result." : "The packed bag made it real.",
        },
      ],
    },
  };
}

function history(...scenes: Scene[]): Run {
  const steps = [1, 2].flatMap(day => seed.actors.map(({ id }): Step => ({
    day, actor: id, through: null, stress: 10, happiness: 10, burden: 0, shift: 0, changed: false,
    crossing: false, response: "",
    goal: {
      kind: "Fear", concern: "c", intensity: 60, since: 1, started: 1, tactic: "verify",
      aim: "Understand", task: "Check sources.", initiative: false, why: "It matters.",
      test: "Unpublished private test.", partners: [],
    },
  })));
  return { steps, scenes };
}

test("Watch shows each changed pair once in story order, with one question for the widest visible gap", () => {
  const work = encounter("research"), home = encounter("home");
  const run = history(work, home, structuredClone(work), encounter("home", 2));
  const snapshot = structuredClone(run);
  const cards = relationshipCards(run, 1, new Set(["Bo"]));
  assert.deepEqual(cards.map(c => c.morning), [true, false]);
  assert.deepEqual(cards.map(c => c.question), [undefined, home.question]);
  assert.equal(cards[0].sides[0].before, cards[0].sides[0].after);
  assert.equal(relationshipCards(run, 1, new Set(["Ari"]))[0].question, work.question);
  assert.deepEqual(relationshipCards(run, 1, new Set(["Dee"])), []);
  assert.deepEqual(relationshipCards(run, 2, new Set(["Bo"])).map(c => c.question), [home.question]);
  assert.equal(morningPath(seed, run, 1)?.scene, home);
  assert.equal(morningBrief(seed, run, 1).question, home.question);
  assert.deepEqual(run, snapshot);
});

test("Only changed observer readings become lessons. Pair packets exclude the other encounter.", () => {
  const run = history(encounter("research"), encounter("home"));
  const first = lessonTrail(seed, run, 1);
  assert.equal(first.learned.length, 3);
  assert.deepEqual(first.carried, []);
  assert.deepEqual(lessonTrail(seed, run, 2), { carried: first.learned, learned: [] });
  const home = lessonTrail(seed, run, 2, new Set(["Bo", "Cy"]));
  assert.equal(home.carried.length, 2);
  assert.doesNotMatch(home.carried.join(" "), /Ari|control|test|Unpublished/);
  assert.deepEqual(lessonTrail(seed, run, 1, new Set(["Ari"])).learned, []);
  assert.deepEqual(lessonTrail(seed, run, 1, new Set(["Dee"])).learned, []);
  const brief = morningBrief(seed, run, 1);
  assert.deepEqual(brief.changes.map(c => c.name), ["Bo", "Cy"]);
  assert.match(brief.changes[0].lines.join(" "), /checked the result.*have time.*in doubt.*control contradicted/);
  assert.doesNotMatch(JSON.stringify(brief.changes[1]), /control|Ari|result/);
  assert.doesNotMatch(JSON.stringify(brief), /Unpublished|Director-only|Expected/);
  const next = morningBrief(seed, run, 2, "2026-01-01");
  assert.equal(next.previousDate, "2026-01-01");
  assert.deepEqual(next.changes, []);
});

test("Watch distinguishes played actions from a goal, even when neither interpretation moved", () => {
  const home = encounter("home");
  for (const s of home.perspective.sides) s.after = s.before;
  const run = history(home);
  assert.deepEqual(relationshipCards(run, 1, new Set(["Cy"])), []);
  assert.deepEqual(morningBrief(seed, run, 1).changes, []);
  assert.deepEqual(lessonTrail(seed, run, 1).learned, []);
  const [first, next] = watchTimeline(seed, run, run);
  assert.equal(first.rows[1].action, "Bo hesitated at the door.");
  assert.equal(first.rows[1].plan, "Bo plans to ask for evidence.");
  assert.equal(first.rows[2].action, "Cy packed a bag.");
  assert.deepEqual(first.rows[2].encounters, ["Bo"]);
  assert.equal(next.rows[1].action, "Bo plans to ask for evidence.");
  assert.equal(next.rows[1].plan, undefined);
});

test("A shared participant keeps both actions while the other people see only their own encounter", () => {
  const run = history(encounter("research"), encounter("home"));
  const control = structuredClone(run);
  control.scenes[1].perspective!.sides[0].after = "He will hear me out.";
  const [first] = watchTimeline(seed, run, control);
  assert.equal(first.rows[1].action, "Bo checked the result. Bo hesitated at the door.");
  assert.doesNotMatch(JSON.stringify(first.rows[0]), /Cy|train|packed|bag/);
  assert.doesNotMatch(JSON.stringify(first.rows[2]), /Ari|checked|test|control/);
  assert.deepEqual(first.rows[1].differences, []);
  assert.ok(first.rows[2].differences.some(d => d.includes("No change")));
});
