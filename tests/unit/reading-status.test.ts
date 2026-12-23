import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MorningBrief } from "../../app/projects/[projectId]/world/briefing/rehearsal/morning-brief";
import { denialIssue, readingLabel, readingReadiness, trialDates, type ReadingStatus } from "../../lib/rehearsal/reading-status";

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

test("Trial denials explain scheduled readiness and saved fallbacks", () => {
  for (const [code, label] of [
    ["trial_pending", "Outside the trial’s morning window"],
    ["trial_expired", "Seven-morning trial ended"],
  ]) {
    assert.equal(readingReadiness(code, true, true), "Off · " + label);
    assert.equal(denialIssue(code), code);
    assert.equal(readingLabel({ model: 0, builtIn: 2, reasons: [denialIssue(code)] }), "Off · 2 built-in · " + label);
  }
});

test("Trial dates use seven New York calendar days on the current schedule", () => {
  const trial = { first_date: "2026-12-28", last_date: "2027-01-03", version: 4 };
  assert.match(trialDates(trial, 4)!, /Dec 28, 2026.*Jan 3, 2027/);
  const dst = { ...trial, first_date: "2027-03-12", last_date: "2027-03-18" };
  assert.match(trialDates(dst, 4)!, /Mar 12.*18, 2027/);
  assert.equal(trialDates(null, 4), null); // Ordinary schedule.
  assert.equal(trialDates(trial, 5), undefined);
  for (const bad of [undefined, {}, false, { ...trial, last_date: "2027-01-04" },
    { ...trial, first_date: "2027-02-29", last_date: "2027-03-07" }]) {
    assert.equal(trialDates(bad, 4), undefined);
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
