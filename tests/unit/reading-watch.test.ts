import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Watch } from "../../app/projects/[projectId]/world/briefing/rehearsal/watch";
import type { Proposal } from "../../lib/characters/reasoning-types";
import { morningBrief } from "../../lib/rehearsal/morning";
import type { Actor, Run, Scene, Seed, Step } from "../../lib/rehearsal/types";
import { lessonTrail, watchTimeline } from "../../lib/rehearsal/watch";

const seed: Seed = {
  day: 1, anchor: null, regions: [], exposures: [], today: "2026-01-01",
  actors: ["Bo", "Cy", "Ari"].map((id): Actor => ({
    id, name: id, role: "supporting", stress: 0, happiness: 0, restStress: 0, restHappiness: 0,
    rate: 0, threshold: 60, scored: false, concerns: [], views: [],
  })),
};
const proposal: Proposal = {
  interpretation: "I think Bo wants me to try again.",
  why: "I remember the last failed control.",
  nextMove: "test", question: "Does Ari name a different test?",
  rule: 3, evidence: ["witnessed", "history"],
};
const scene: Scene = {
  day: 1, left: "Ari", right: "Bo", thread: 0, repeat: false, cause: "", readings: [], question: proposal.question,
  perspective: { kind: "research", gap: 1, sides: [
    { actor: "Ari", partner: "Bo", before: "I feel sure.", after: proposal.interpretation,
      why: proposal.why, action: "Ari showed the result.", proposal },
    { actor: "Bo", partner: "Ari", before: "I feel ready.", after: "I need time.",
      why: "The result surprised me.", action: "Bo asked for a pause." },
  ] },
};
const task = "Propose a test of the method.";
function history(): Run {
  return {
    scenes: [structuredClone(scene)],
    steps: [1, 2, 3].flatMap(day => seed.actors.map(({ id }): Step => ({
      actor: id, day, through: null, stress: 0, happiness: 0, burden: 0, shift: 0, changed: false,
      crossing: false, response: "",
      goal: {
        concern: "c", intensity: 50, aim: "Understand", test: "Review", kind: "Fear", tactic: "probe",
        why: "An open concern.", since: 1, started: 1, task: "Check the result.", initiative: false, partners: [],
        ...(day === 2 && id === "Ari" && { task, readingMove: { day: 1, partner: "Bo", move: "test" } }),
      },
    }))),
  };
}

function render(path: Run, day = 1) {
  return renderToStaticMarkup(createElement(Watch, { seed, path, baseline: path, initialDay: day }));
}

test("Only the director's card identifies a possible move and distinguishes a model reading from a fallback", () => {
  const run = history(), copy = structuredClone(run);
  const html = render(run);
  assert.match(html, /Model reading · Rule 3/);
  assert.match(html, /Built-in reading/);
  assert.match(html, /Possible next move.*Propose a test/);
  assert.match(html, /What I saw · My experience/);
  const brief = morningBrief(seed, run, 1);
  assert.equal(brief.question, proposal.question);
  const [today] = watchTimeline(seed, run, run);
  assert.doesNotMatch(JSON.stringify(today), /Propose a test|nextMove|Rule 3/);
  assert.doesNotMatch(JSON.stringify(today.rows.filter(row => row.actor !== "Ari")), /failed control|try again/);
  assert.doesNotMatch(JSON.stringify(brief.changes), /Propose a test|nextMove/);
  assert.doesNotMatch(JSON.stringify(lessonTrail(seed, run, 2, new Set(["Bo","Cy"]))), /failed control|try again/);
  assert.deepEqual(run, copy);
  delete run.scenes[0].perspective!.sides[0].proposal;
  assert.doesNotMatch(render(run), /Model reading|Built-in reading|Possible next move/);
});

test("An adopted plan is visible even when its broad tactic stayed the same. It never implies a performed act", () => {
  const run = history();
  const today = watchTimeline(seed, run, run)[1].rows[2];
  assert.equal(today.action, "Ari · Plan after meeting Bo on Day 1 · " + task);
  assert.equal(today.important, true);
  assert.equal(today.task, undefined);
  const brief = morningBrief(seed, run, 2);
  assert.deepEqual(brief.changes, [{ name: "Ari", lines: ["Plan after meeting Bo on Day 1 · " + task] }]);
  assert.match(brief.question, /Ari.*plan/);
  assert.deepEqual(morningBrief(seed, run, 3).changes, []);
  assert.doesNotMatch(render(run, 2), /Possible next move|Ari proposed|failed control/);
});

test("A new meeting keeps the played action, original plan and current question separate", () => {
  const run = history(), follow = structuredClone(scene);
  follow.day = 2;
  follow.repeat = true;
  follow.question = "Does Bo try the method alone?";
  const side = follow.perspective!.sides[0];
  delete side.proposal;
  side.action = "Ari closed the notebook.";
  side.before = proposal.interpretation;
  side.after = "I may have misread the pause.";
  side.why = "Bo left first.";
  run.scenes.push(follow);
  const row = watchTimeline(seed, run, run)[1].rows[2];
  assert.equal(row.action, side.action);
  assert.equal(row.task, "Plan after meeting Bo on Day 1 · " + task);
  const brief = morningBrief(seed, run, 2);
  assert.equal(brief.question, follow.question);
  assert.match(render(run, 2), /Does Bo try the method alone/);
  assert.doesNotMatch(JSON.stringify(brief), /Ari proposed|Does Ari name/);
  side.after = side.before;
  const unchanged = morningBrief(seed, run, 2).changes.find(change => change.name === "Ari");
  assert.deepEqual(unchanged?.lines, [side.action, row.task]);
});

test("Watch counts the whole day, including built-in pairs beside a model pair, even with unchanged views", () => {
  const run = history();
  const pair = structuredClone(scene);
  pair.perspective!.kind = "home";
  pair.left = "Cy";
  pair.perspective!.sides[0].actor = "Cy";
  pair.perspective!.sides[1].partner = "Cy";
  delete pair.perspective!.sides[0].proposal;
  run.scenes[0].perspective!.sides[1].proposal = proposal;
  run.scenes.push(pair);
  const html = renderToStaticMarkup(createElement(Watch, {
    seed, path: run, baseline: run, initialDay: 1, readingIssues: { 1: ["daily_exhausted"] },
  }));
  assert.match(html, /Character readings · Mixed · 2 model, 2 built-in · Daily allowance used up/);
  assert.equal(html.match(/Built-in reading/g)?.length, 2);
  for (const side of pair.perspective!.sides) side.before = side.after;
  assert.match(render(run), /Mixed · 2 model, 2 built-in · Reason not recorded/);
  assert.doesNotMatch(render(run, 2), /Mixed|daily_exhausted|Daily allowance/);
});
