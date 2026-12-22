import assert from "node:assert/strict";
import test from "node:test";
import { fictionalExtension, repairWindow } from "../../lib/rehearsal/repair-trial";
import type { Reception } from "../../lib/rehearsal/demand";
import type { Seed } from "../../lib/rehearsal/types";

const first: Reception = {
  kind: "demand",
  day: 4,
  request: "origin",
  partner: "other",
  trust: null,
  alert: 0.75,
  reading: "doubted",
  reason: "Test",
};
const gentle: Reception = {
  kind: "gentle",
  day: 12,
  request: "two",
  partner: "other",
  trust: null,
  alert: 0.5,
  originalDay: 4,
  accepted: false,
};
const ack: Reception = { ...gentle, kind: "ack", day: 15, request: "outgoing", accepted: true, alert: 0 };

test("An acknowledgment on a different outgoing thread can be the repair after a rejected overture", () => {
  const events = [first, gentle, ack];
  assert.equal(repairWindow(events, "origin", 10, 19), ack);
  assert.equal(repairWindow(events, "origin", 10, 15), gentle);
  assert.equal(repairWindow(events, "origin", 15, 20), undefined);
  assert.equal(repairWindow([first, { ...ack, partner: "stranger" }], "origin", 10, 19), undefined);
  assert.equal(repairWindow([first, { ...ack, originalDay: 2 }], "origin", 10, 19), undefined);
});
test("A later demand or prior repair cannot be credited as reversal of the first encounter", () => {
  const restarted: Reception = { ...first, day: 7, request: "later" };
  assert.equal(repairWindow([first, restarted, ack], "origin", 10, 19), undefined);
  assert.equal(repairWindow([first, ack, { ...restarted, day: 20 }], "origin", 10, 19), ack);
  assert.equal(repairWindow([first, { ...ack, day: 7 }, ack], "origin", 10, 19), undefined);
  assert.equal(repairWindow([first, ack], "origin", 4, 19), undefined);
});
test("The offline extension copies only the report angle and timing into a fictional exposure", () => {
  const input: Seed = {
    day: 1,
    anchor: "2026-01-02",
    today: "2026-02-01",
    actors: [],
    regions: [],
    exposures: [
      {
        actor: "observer",
        day: 2,
        through: "2026-01-03",
        coverage: true,
        surveys: [],
        cues: [
          {
            type: "Report",
            angle: "standard",
            id: "source",
            subject: "topic",
            date: "2026-01-02",
            title: "PRIVATE",
            reason: "PRIVATE",
            question: "PRIVATE",
            concern: "concern",
            effect: "uncertain",
            stress: 9,
            happiness: -8,
          },
        ],
      },
    ],
  };
  const copy = fictionalExtension(input, "source", 4);
  assert.equal(input.exposures.length, 1);
  assert.equal(input.today, "2026-02-01");
  const later = copy.exposures[1];
  assert.equal(later.day, 42);
  assert.equal(later.through, "2026-02-12");
  assert.equal(later.cues[0].date, "2026-02-11");
  assert.equal(later.cues[0].stress, 0);
  assert.equal(later.cues[0].happiness, 0);
  assert.doesNotMatch(JSON.stringify(later), /PRIVATE/);
  assert.throws(() => fictionalExtension(copy, "source", 5));
  assert.throws(() => fictionalExtension({ ...input, today: "2026-01-01" }, "source", 5));
  assert.throws(() => fictionalExtension(input, "missing", 5));
  assert.throws(() => fictionalExtension(input, "source", 10));
});
