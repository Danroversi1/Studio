import assert from "node:assert/strict";
import test from "node:test";
import { reportEncounter } from "../../lib/rehearsal/report-encounter";
import type { Actor, Cue, Run, Seed, Step, Tactic } from "../../lib/rehearsal/types";

const selection = { requester: "a", partner: "b", report: "v1", day: 2 };
const date = "2026-05-01";

function fixture(previous = true) {
  const cast = ["a", "b"];
  const actors: Actor[] = cast.map((id) => ({
    id,
    name: id,
    role: "supporting",
    restHappiness: 0,
    restStress: 0,
    stress: 0,
    happiness: 0,
    rate: 0,
    threshold: 50,
    scored: false,
    views: [],
    concerns: [
      { id: id + "-goal", kind: "Fear", title: "private " + id, test: "private", intensity: 15, fade: 1 },
    ],
  }));
  const steps: Step[] = [];
  const seed: Seed = { day: 1, anchor: date, today: "2026-05-03", actors, exposures: [], regions: [] };
  const daySeen = (actor: string) => (previous && actor === "b" ? 1 : 2);
  for (const actor of cast) {
    const concern = actor + "-goal";
    const cue: Cue = {
      id: "v1",
      subject: "research",
      title: "A new claim",
      date,
      reason: "private " + actor,
      type: "Report",
      concern,
      effect: "uncertain",
      happiness: 0,
      stress: 0,
    };
    const day = daySeen(actor);
    seed.exposures.push({ actor, day, coverage: true, through: date, surveys: [], cues: [{ ...cue }] });
    for (let d = day; d <= 2; d++) {
      steps.push({
        actor,
        day: d,
        through: date,
        stress: 0,
        happiness: 0,
        response: "",
        burden: 0,
        shift: 0,
        crossing: false,
        changed: false,
        ...(d === day && { cue }),
        goal: {
          concern,
          intensity: 14,
          tactic: actor === "a" ? "verify" : "consult",
          aim: "private",
          test: "private",
          kind: "Fear",
          why: "",
          since: 1,
          started: 1,
          task: "",
          initiative: false,
          partners: [],
        },
      });
    }
  }
  const reading = (observer: string, target: string, observed: Tactic) => ({
    observer,
    target,
    sourceDay: daySeen(observer),
    observed,
    expected: observed,
    nextExpected: observed,
    basis: "private",
    update: "private",
  });
  const path: Run = {
    steps,
    scenes: [
      {
        day: 2,
        left: "b",
        right: "a",
        thread: 0,
        repeat: false,
        cause: "",
        question: "",
        readings: [reading("a", "b", "consult"), reading("b", "a", "verify")],
      },
    ],
  };
  return { seed, path };
}

test("An ordinary report opens a witnessed check only on the same public version", () => {
  for (const previous of [true, false]) {
    const { seed, path } = fixture(previous);
    const expected = { ...selection, requesterConcern: "a-goal", partnerConcern: "b-goal" };
    assert.deepEqual(reportEncounter(seed, path, selection), expected);
    path.steps[0].cue!.question = "A different private interpretation";
    path.scenes[0].readings[0].expected = "pause";
    path.steps.push({ ...path.steps[0], day: 3, cue: undefined });
    assert.deepEqual(reportEncounter(seed, path, selection), expected);
    assert.equal(reportEncounter(seed, path, { ...selection, report: "v2" }), undefined);
    assert.equal(reportEncounter(seed, path, { ...selection, partner: "a" }), undefined);
  }
});

test("Reject undated, inconsistent, inaccessible, private or unwitnessed routes", () => {
  type World = ReturnType<typeof fixture>;
  const cases: Record<string, (world: World) => void> = {
    absent: ({ seed }) => seed.exposures.pop(),
    missing: ({ path }) => delete path.steps[1].cue,
    coverage: ({ seed }) => (seed.exposures[0].coverage = false),
    future: ({ seed, path }) => (seed.exposures[1].through = path.steps[1].through = "2026-05-05"),
    unpublished: ({ seed, path }) =>
      (seed.exposures[0].cues[0].date = path.steps[0].cue!.date = "2026-05-02"),
    malformed: ({ seed, path }) => (seed.exposures[0].through = path.steps[0].through = "2026-04-31"),
    stale: ({ seed }) => (seed.exposures[0].cues[0].id = "v2"),
    market: ({ seed, path }) => (seed.exposures[0].cues[0].type = path.steps[0].cue!.type = "Market"),
    changed: ({ seed, path }) =>
      (seed.exposures[0].cues[0].title = path.steps[0].cue!.title = "Another claim"),
    duplicate: ({ seed }) => seed.exposures.push(seed.exposures[0]),
    private: ({ seed }) => (seed.actors[1].concerns[0].sharing = { shareable: "no", outside: true }),
    conditional: ({ path }) => (path.steps[0].goal!.sharing = { shareable: "conditional", outside: true }),
    expired: ({ seed }) => (seed.actors[1].concerns[0].fade = 15),
    unrelated: ({ path }) => (path.steps[2].goal!.concern = "other-goal"),
    paused: ({ path }) => (path.steps[2].goal!.tactic = "pause"),
    absentScene: ({ path }) => path.scenes.pop(),
    predictionOnly: ({ path }) => (path.scenes[0].readings[1].observed = "consult"),
    noSource: ({ path }) => delete path.scenes[0].readings[1].sourceDay,
    changedTactic: ({ path }) => (path.steps[0].goal!.tactic = "press"),
    staleSource: ({ path }) => (path.scenes[0].readings[1].sourceDay = 0),
  };
  for (const [name, edit] of Object.entries(cases)) {
    const world = fixture();
    edit(world);
    assert.equal(reportEncounter(world.seed, world.path, selection), undefined, name);
  }
});
