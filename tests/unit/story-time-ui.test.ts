import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import { CanonStory, StoryTrace } from "../../app/projects/[projectId]/world/briefing/rehearsal/story-time";
import { MorningBrief } from "../../app/projects/[projectId]/world/briefing/rehearsal/morning-brief";
import { Watch } from "../../app/projects/[projectId]/world/briefing/rehearsal/watch";
import { storyBranch, type StoryView } from "../../lib/rehearsal/story-view";
import type { Actor, Run, Seed, Step } from "../../lib/rehearsal/types";

const view: StoryView = {
  day: 2, branch: "Test branch", warnings: ["This day needs a source check."],
  items: [
    { day: 2, actorId: "reader", actor: "Ari", source: "emerged", label: "Received", detail: "A second opinion." },
    { day: 1, actorId: "reader", actor: "Ari", source: "documented", label: "Report", detail: "Two observations.",
      ref: "https://example.org/report" },
    { day: 2, actorId: "other", actor: "Ari", source: "assumption", label: "Director event", detail: "Other perspective." },
    { day: 0, source: "approved", label: "First event", detail: "Approved opening.", ref: "https://user:secret@example.org" },
    { day: 3, actorId: "reader", actor: "Ari", source: "emerged", label: "Later event", detail: "Future result." },
  ],
};

test("Story Time renders a dated film view, safe links and distinct source labels", () => {
  const html = renderToStaticMarkup(createElement(CanonStory, { view }));
  assert.match(html, /As of story day 2 · Branch Test branch/);
  assert.match(html, /This day needs a source check/);
  assert.match(html, /href="https:\/\/example.org\/report"/);
  assert.match(html, /Approved fiction.*Documented source.*Simulation.*Assumption/);
  assert.doesNotMatch(html, /secret|Future result/);
  const noView = renderToStaticMarkup(createElement(CanonStory, { view: null }));
  assert.match(noView, /film timeline is unavailable/i);
  assert.doesNotMatch(noView, /story day [0-9]/);
});

test("Two people sharing a name do not share their dated observation trail", () => {
  const html = renderToStaticMarkup(createElement(StoryTrace, { view, actorId: "reader" }));
  assert.match(html, /Two observations.*A second opinion/);
  assert.doesNotMatch(html, /Other perspective|Approved opening|Future result|actorId|reader/);
});

const seed: Seed = {
  day: 1, today: "2026-01-01", anchor: null, exposures: [], regions: [],
  actors: ["Ari", "Bo"].map((id): Actor => ({
    id, name: id, role: "supporting", stress: 0, happiness: 0, restStress: 0, restHappiness: 0,
    rate: 0, threshold: 60, scored: false, concerns: [], views: [],
  })),
};
const step = (day: number, actor = "Ari"): Step => ({
  actor, day, through: seed.today, stress: 0, shift: 0, burden: 0, happiness: 0,
  response: "", changed: false, crossing: false,
});
const branch = storyBranch("abcdef10-0000-0000-0000-000000000000");
const watch = (steps: Step[]) => {
  const path: Run = { steps, scenes: [] };
  return renderToStaticMarkup(createElement(Watch, { seed, path, baseline: path, initialDay: 1, branch }));
};

test("Watch and the morning card share a saved branch, without revealing tomorrow in a selector", () => {
  const html = watch([{
    ...step(1), labReplies: [{ request: "a", text: "Delivered today." }],
  }, {
    ...step(2), directorBeats: [{ id: "later", day: 2, origin: "director", basis: "fiction",
      actors: ["Ari"], text: "Tomorrow's surprise.", intensity: 1 }],
  }]);
  const brief = renderToStaticMarkup(createElement(MorningBrief, {
    brief: { opening: true, previousDate: undefined, events: [], changes: [], question: "Will she ask?" },
    day: 1, date: seed.today, branch,
  }));
  for (const text of [html, brief]) assert.ok(text.includes("As of story day 1 · Branch " + branch));
  assert.match(html, /How did Ari know.*Delivered today/);
  assert.doesNotMatch(html, /Tomorrow|surprise/);
});

test("A future source is excluded in Watch, with a reason and a valid receipt still visible", () => {
  const html = watch([{
    ...step(1), inbox: [{ sent: 2, request: "a", sender: "Bo", question: "When?", text: "Future message." }],
    labReplies: [{ request: "b", text: "Confirmed counts." }],
  }]);
  assert.match(html, /source or receipt could not be placed/i);
  assert.match(html, /Confirmed counts/);
  assert.doesNotMatch(html, /Future message/);
});

test("A warning for one observer leaves another person's valid evidence visible", () => {
  const html = watch([{
    ...step(1), inbox: [{ sent: 2, request: "a", sender: "Bo", question: "When?", text: "Private future." }],
  }, {
    ...step(1,"Bo"), labReplies: [{ request: "b", text: "Evidence for Bo." }],
  }]);
  assert.doesNotMatch(html, /Private future/);
  assert.match(html, /Lab · Evidence for Bo/);
});

test("An undated older report stays marked as an assumption, not a verified archive source", () => {
  const html = watch([{
    ...step(1), cue: { type: "Report", title: "An older report", date: seed.today, reason: "A concern",
      id: "r", concern: "c", effect: "uncertain", stress: 0, happiness: 0, subject: "s" },
  }]);
  assert.match(html, /no separate archive date/);
  assert.match(html, /Report · An older report/);
  assert.match(html, /Assumption.*Report in an earlier record/);
  assert.doesNotMatch(html, /Documented source|Check the dated sources/);
});
