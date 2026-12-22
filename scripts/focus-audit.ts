// Read-only audit of the frozen first policy draw. Never substitute a more
// favorable draw from the examples or count repeated draws as separate settings.
import { deepStrictEqual as same, ok } from "node:assert";
import { probe } from "../lib/rehearsal/learning";
import { perceivedRisk } from "../lib/rehearsal/commitment-reading";
import { launchPressure, type PressureInput } from "../lib/rehearsal/launch-pressure";
import type { evidenceDecision } from "../lib/rehearsal/evidence-decision";

const conditions = ["severe", "defect", "clear"] as const;
const ages = [14, 30, 90, 180];
const interpretations = ["protect", "deliver"] as const;
const cycles = ["repeat", "normal", "noForecast", "forecastOnly", "quiet"] as const;
const packet = { test: -0.2, pending: 0, officer: -0.075, warning: 0.15, adverse: 0.2, both: -0.275 };
const round = (x: number) => Math.round(x * 1e9) / 1e9;
type Focus = "delay" | "action" | "neutral";
type Condition = (typeof conditions)[number];
type Arm = {
  decision: string;
  margin: number;
  correction: number;
  perceived: number;
  scores: Record<string, number>;
};
type Row = {
  condition: Condition;
  age: number;
  interpretation: (typeof interpretations)[number];
  variant: keyof typeof packet;
  cycle: (typeof cycles)[number];
  first: {
    index: number;
    draw: number;
    explore: boolean;
    urgency: number;
    focus: { threat: Focus };
    evidence: { risk: number };
    none: Arm;
    risk: Arm;
    verdicts: { calibration: string };
  };
};
type Archive = {
  rows: Row[];
  replay: { branch: NonNullable<ReturnType<typeof evidenceDecision>> };
  schedule: PressureInput[];
  copies: { notice: { condition: Condition }; learning: { memory?: { correction: number } } }[];
};
function tally() {
  return {
    settings: 0,
    riskIncreases: 0,
    rawChanges: 0,
    robustChanges: 0,
    minBaselineMargin: null as number | null,
    maxBaselineMargin: null as number | null,
  };
}
type Tally = ReturnType<typeof tally>;

export function auditFocus(input: unknown) {
  const {
    rows,
    replay: { branch: b },
    schedule,
    copies,
  } = input as Archive;
  const byFocus: Record<Focus, Tally> = { neutral: tally(), delay: tally(), action: tally() };
  const byOutcome: Record<Condition, Tally> = { severe: tally(), defect: tally(), clear: tally() };
  const overall = tally(),
    patterns = new Set<string>(),
    seen = new Set<string>();
  const settings =
    conditions.length * ages.length * interpretations.length * Object.keys(packet).length * cycles.length;
  ok(Array.isArray(rows) && rows.length === settings && schedule.length === ages.length);
  same(
    copies.map((x) => x.notice.condition),
    conditions,
  );
  // The frozen conditional branch had two equally weighted leading commitments.
  same(b.reason.competition, b.perspective.service);
  ok(b.released && b.day > 0 && b.perspective.strain === 1);
  for (const { condition, age, interpretation, variant, cycle, first: f } of rows) {
    ok(
      conditions.includes(condition) &&
        ages.includes(age) &&
        interpretations.includes(interpretation) &&
        cycles.includes(cycle) &&
        typeof variant === "string" &&
        Object.hasOwn(packet, variant),
    );
    const key = JSON.stringify([condition, age, interpretation, variant, cycle]);
    ok(!seen.has(key));
    seen.add(key);
    const focus = f.focus.threat;
    same(focus, interpretation === "protect" ? "neutral" : "delay");
    same(f.index, 0);
    same(f.evidence.risk, round(0.5 + packet[variant]));
    const world = schedule[ages.indexOf(age)];
    const { pressure } = launchPressure(
      {
        ...world,
        confirmed: cycle === "forecastOnly" || cycle === "quiet" ? [] : world.confirmed,
        forecasts: cycle === "noForecast" || cycle === "quiet" ? [] : world.forecasts,
      },
      { saturation: cycle === "normal" ? 3 : 1 },
    );
    same(f.urgency, pressure);
    const delay = round((pressure * b.reason.competition) / 400);
    const record = copies[conditions.indexOf(condition)].learning.memory;
    same(!!record, condition !== "clear");
    const retained = round((record?.correction ?? 0) * 2 ** (-age / (condition === "defect" ? 14 : 120)));
    const context = { actor: b.actor, day: b.day + 4 + age, id: "new-review", situation: "release-window" };
    // Rebuild both score vectors from the same pre-credit opening. Check
    // the tie order as well as the winning margin against the original seed.
    for (const [arm, correction] of [
      [f.none, 0],
      [f.risk, retained],
    ] as const) {
      same(arm.correction, correction);
      same(arm.perceived, perceivedRisk(f.evidence.risk, focus, 1, correction));
      const scores = {
        verify: round(b.scores.verify! + 2 * (b.delay - delay)),
        confront: round(b.scores.confront! + b.delay - delay),
        escalate: round(
          b.scores.escalate! + b.perspective.penalty - round((b.perspective.service * arm.perceived) / 400),
        ),
      };
      same(arm.scores, scores);
      const pick = probe(context, "consequence-memory-v1/0", scores, []);
      same(f.draw, pick.draw);
      same(f.explore, pick.explore);
      const names: Record<string, string> = {
        verify: "back-delay",
        confront: "demand-fix",
        escalate: "exception",
      };
      same(arm.decision, names[pick.on]);
      const [a, z] = Object.values(scores).sort((x, y) => y - x);
      same(arm.margin, round(a - z));
    }
    const changed = f.none.decision !== f.risk.decision;
    const fragile = Math.min(f.none.margin, f.risk.margin) < 0.01;
    same(
      f.verdicts.calibration,
      f.explore ? "exploration" : fragile ? "fragile" : changed ? "changed" : "same",
    );
    for (const t of [overall, byFocus[focus], byOutcome[condition]]) {
      t.settings++;
      if (f.risk.perceived > f.none.perceived) t.riskIncreases++;
      if (!changed) continue;
      t.rawChanges++;
      if (!fragile && !f.explore) t.robustChanges++;
      t.minBaselineMargin = Math.min(t.minBaselineMargin ?? Infinity, f.none.margin);
      t.maxBaselineMargin = Math.max(t.maxBaselineMargin ?? 0, f.none.margin);
    }
    // Collapse the same packet and directional choice across clocks and ages.
    if (changed)
      patterns.add([condition, interpretation, variant, f.none.decision, f.risk.decision].join("/"));
  }
  return {
    settings,
    nonNeutral: settings - byFocus.neutral.settings,
    byFocus,
    byOutcome,
    overall,
    patterns: [...patterns].sort(),
  };
}
