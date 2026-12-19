import test from "node:test";
import assert from "node:assert/strict";
import { relatedExperiments, relatedTheme, societyPlan, societyShift } from "../../lib/rehearsal/society";
import type { Actor, Experiment, Exposure, Seed, Survey } from "../../lib/rehearsal/types";

function actor(id: string, title: string, stake?: string): Actor {
  return {
    id,
    name: id,
    role: "supporting",
    stress: 0,
    happiness: 0,
    restStress: 0,
    restHappiness: 0,
    rate: 30,
    threshold: 60,
    scored: false,
    views: [],
    concerns: [{ id, title, stake, test: "Find proof", kind: "Fear", intensity: 60, fade: 0 }],
  };
}
const seed: Seed = {
  day: 1,
  anchor: "2026-12-18",
  today: "2026-12-19",
  regions: ["US", "EU"],
  exposures: [],
  actors: [
    actor("A", "Will I lose my job?"),
    actor("B", "Keep the apartment", "Pay the rent"),
    actor("C", "GPU prices"),
  ],
};
const plan: Experiment = { actor: "A", region: "US", theme: "jobs", strength: 3 };
const survey: Survey = {
  region: "US",
  theme: "jobs",
  trend: "worse",
  source: "Test poll",
  date: "2026-12-19",
};
const exposure: Exposure = {
  actor: "A",
  day: 2,
  through: seed.today,
  coverage: false,
  cues: [],
  surveys: [survey],
};

test("Cast influence requires explicit selection, one valid profile per person and an enabled region", () => {
  const second: Experiment = { ...plan, actor: "B", strength: 1 };
  assert.equal(societyPlan(seed).size, 0);
  assert.deepEqual(societyPlan(seed, plan), societyPlan(seed, [plan]));
  assert.deepEqual([...societyPlan(seed, [plan, second]).values()], [plan, second]);
  for (const other of [
    plan,
    { ...plan, region: "EU" } as const,
    { ...plan, strength: 100 } as unknown as Experiment,
  ]) {
    assert.deepEqual([...societyPlan(seed, [plan, second, other]).values()], [second]);
    assert.deepEqual([...societyPlan(seed, [other, second, plan]).values()], [second]);
  }
  assert.equal(societyPlan({ ...seed, regions: ["EU"] }, plan).size, 0);
  for (const bad of [
    { actor: "missing" },
    { theme: "sports" },
    { region: "XX" },
    { strength: 0 },
    { strength: 4 },
    { strength: 1.5 },
  ]) {
    assert.equal(societyPlan(seed, { ...plan, ...bad } as Experiment).size, 0);
  }
});

test("A director can add related concerns without losing existing choices or assigning the rest of the cast", () => {
  const initial = structuredClone(seed);
  assert.deepEqual(relatedExperiments(seed, "EU", 1, [plan]), [
    plan,
    { actor: "B", region: "EU", theme: "affordability", strength: 1 },
  ]);
  assert.deepEqual(relatedExperiments({ ...seed, regions: ["US"] }, "EU", 1, [plan]), [plan]);
  assert.deepEqual(
    relatedExperiments(seed, "US", 2).map((p) => p.theme),
    ["jobs", "affordability"],
  );
  assert.deepEqual(relatedTheme(seed.actors[1]), { theme: "affordability", title: "Pay the rent" });
  assert.deepEqual(seed, initial);
});

test("Topic suggestions need one concrete live household theme", () => {
  assert.equal(relatedTheme(actor("A", "Afford food", "Fear of layoffs")), undefined);
  const dormant = actor("A", "Consumer confidence");
  dormant.concerns[0].intensity = 0;
  assert.equal(relatedTheme(dormant), undefined);
  for (const title of [
    "AI training jobs",
    "Rising energy costs",
    "Power prices in data centres",
    "Cron job failures",
    "Personal safety",
    "Meet a deadline",
  ]) {
    const a = actor("A", title);
    a.concerns[0].test = "Keep my job";
    a.concerns[0].commitment = "Household finances";
    assert.equal(relatedTheme(a), undefined);
  }
  assert.equal(relatedTheme(actor("A", "Grocery prices"))?.theme, "prices");
  assert.equal(relatedTheme(actor("A", "Safeguard family finances"))?.theme, "wellbeing");
  assert.equal(relatedTheme(actor("A", "AI could take people’s jobs"))?.theme, "jobs");
});

test("Survey pull is signed, local, capped and restricted to a quiet recovery after Day 1", () => {
  for (const strength of [1, 2, 3] as const) {
    assert.deepEqual(societyShift(exposure, { ...plan, strength }, true, seed.today), {
      survey,
      shift: strength,
    });
    const up = { ...survey, trend: "better" } as const;
    assert.deepEqual(societyShift({ ...exposure, surveys: [up] }, { ...plan, strength }, true, seed.today), {
      survey: up,
      shift: -strength,
    });
  }
  assert.equal(societyShift(exposure, plan, false, seed.today).shift, 0);
  assert.equal(societyShift(exposure, undefined, true, seed.today).shift, 0);
  assert.equal(societyShift(undefined, plan, true, seed.today).shift, 0);
  assert.equal(
    societyShift(exposure, { ...plan, strength: 4 } as unknown as Experiment, true, seed.today).shift,
    0,
  );
  assert.equal(societyShift(exposure, plan, true, "2026-12-18").shift, 0);
  for (const change of [
    { actor: "B" },
    { day: 1 },
    { through: null },
    { through: "2026-12-18" },
    { through: "2026-12-00" },
  ]) {
    assert.deepEqual(societyShift({ ...exposure, ...change }, plan, true, seed.today), { shift: 0 });
  }
});

test("Only one verified trend within the personal 92-day horizon can move a target", () => {
  const measure = (...changes: Partial<Survey>[]) =>
    societyShift(
      { ...exposure, surveys: changes.map((change) => ({ ...survey, ...change })) },
      plan,
      true,
      seed.today,
    );
  assert.equal(measure({ date: "2026-09-18" }).shift, 3);
  assert.equal(measure({}, { region: "EU" }, { theme: "prices" }).shift, 3);
  assert.deepEqual(measure(), { shift: 0 });
  assert.deepEqual(measure({}, { trend: "better" }), { shift: 0 });
  for (const bad of [
    { source: " " },
    { trend: "mixed" },
    { trend: "steady" },
    { date: "2026-09-17" },
    { date: "2026-12-20" },
    { date: "2026-11-31" },
    { date: "n/a" },
    { region: "EU" },
    { theme: "prices" },
  ]) {
    assert.deepEqual(measure(bad as Partial<Survey>), { shift: 0 });
  }
});
