import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MorningBrief } from "../../app/projects/[projectId]/world/briefing/rehearsal/morning-brief";
import { readingLabel, readingReadiness, type ReadingStatus } from "../../lib/rehearsal/reading-status";

test("Current readiness requires an affirmative check and working setup", () => {
  assert.equal(readingReadiness("ready", true, true), "On · For eligible meetings");
  assert.match(readingReadiness("ready", false, true), /Off · Daily setup/);
  assert.match(readingReadiness("ready", true, false), /Off · Model unavailable/);
  assert.match(readingReadiness("schedule_changed", true, true), /Off · Schedule changed/);
  assert.match(readingReadiness("permission_missing", true, true), /Off · No permission/);
  assert.match(readingReadiness("daily_off", true, true), /Off · No daily allowance/);
  assert.match(readingReadiness("monthly_limit", true, true), /Off · Monthly budget/);
  for (const value of [true, null, {}, "private", "toString", "manual", "__proto__"]) {
    assert.equal(readingReadiness(value, true, true), "Status unavailable");
  }
});

test("The morning line reports saved output and gives legacy summaries no invented source", () => {
  function render(characterReadings?: ReadingStatus) {
    return renderToStaticMarkup(createElement(MorningBrief, {
      brief: { opening: true, previousDate: undefined, events: [], changes: [], question: "Will she ask?", characterReadings },
      day: 1, date: "2026-01-01",
    }));
  }
  assert.match(render(), /Character readings · Source not recorded/);
  assert.match(render({model: 4, builtIn: 0, reasons: []}), /Character readings · On · 4 model/);
  assert.match(render({model: 0, builtIn: 4, reasons: ["schedule_changed"]}), /Off · 4 built-in · Schedule changed/);
  assert.match(render({model: 1, builtIn: 3, reasons: ["invalid"]}), /Mixed · 1 model, 3 built-in · No valid reply/);
  assert.match(readingLabel({model: 0, builtIn: 0, reasons: ["quiet"]}), /Off · No eligible meeting/);
});
