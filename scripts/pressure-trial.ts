// Private follow-up. Read only the original opening and signed notice.
// Initiative, market scope, charter and outcomes remain in rehearsal.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pressureFixture } from "../tests/unit/pressure-fixture";
import { date } from "../tests/unit/standing-fixture";
import { reviewStop, type BoardReview } from "../lib/rehearsal/board-review";
import { discoverMarkets, type Discovery } from "../lib/rehearsal/market-discovery";
import { readRivals } from "../lib/rehearsal/rival-reading";
import {
  pressureDecision,
  settlePressure,
  type ReleaseOpening,
  type RiskSettings,
} from "../lib/rehearsal/pressure-decision";
import { learnRelease, type Gate } from "../lib/rehearsal/release-charter";
import type { PressureInput } from "../lib/rehearsal/launch-pressure";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const same = (x: unknown, y: unknown) => {
  if (JSON.stringify(x) !== JSON.stringify(y)) throw Error("Unmatched arms");
};
type Parent = {
  start: Pick<ReleaseOpening, "aims"> & { notice: { due: number; completed: number }; received: number };
  charter: ReleaseOpening["charter"];
  gate: Gate;
  balance: ReleaseOpening["balance"];
};
function prepare(parent: Parent) {
  const { start, charter, gate, balance } = parent;
  const { input, viewer, confirmed, attention } = pressureFixture();
  if (
    start.received !== gate.day ||
    gate.day !== 23 ||
    start.notice.completed - start.notice.due !== gate.slip.lostDays ||
    viewer.actor.id !== charter.executive ||
    charter.exception !== null ||
    gate.safety
  )
    throw Error("Wrong parent");
  const open: ReleaseOpening = {
    charter: { ...charter, exception: charter.executive },
    gate,
    balance,
    aims: start.aims,
  };
  const catalog = discoverMarkets(input, 30);
  const series = (c: Discovery) =>
    Array.from({ length: 23 }, (_, i) =>
      readRivals(c, viewer, i + 1, attention.filter((x) => x.day === i + 1 && x.origin === "watch").length),
    );
  const ordinary = series(input);
  const remove = (market: string, day: number) => {
    const add = catalog.history.find((h) => h.market === market && h.action === "add")!;
    const copy: Discovery = {
      ...input,
      commands: [{ film: input.film, type: "undo", market, observed: day, recorded: day, entry: add.entry }],
    };
    const alternate = series(copy);
    same(alternate.slice(0, day - 1), ordinary.slice(0, day - 1));
    if (alternate.slice(day - 1).some((d) => d.readings.some((r) => r.market === market)))
      throw Error("Undo failed");
    return { day, log: discoverMarkets(copy, 30).history, alternate };
  };
  const undo = remove("m", 23),
    removeMood = remove("bench", 15);
  const intake = ordinary[22];
  same([intake.stress, intake.happiness], [undo.alternate[22].stress, undo.alternate[22].happiness]);
  if (
    !ordinary[14].stress ||
    intake.forecasts.length !== 1 ||
    intake.forecasts[0].drift <= 0 ||
    confirmed.length !== 3
  )
    throw Error("Missing watch");
  const world: PressureInput = {
    confirmed,
    forecasts: intake.forecasts,
    asOf: intake.through,
    lastOwnRelease: date(8),
  };
  const { id, restStress, restHappiness, threshold } = viewer.actor;
  const reader = {
    id,
    restStress,
    restHappiness,
    threshold,
    stress: restStress + intake.stress,
    happiness: restHappiness + intake.happiness,
  };
  return { open, reader, world, catalog, ordinary, undo, removeMood, fixture: { input, viewer, attention } };
}
type Setup = ReturnType<typeof prepare>;
function path(p: Setup, index: number, saturation: number, strained: boolean) {
  const seed = "release-test-v1/" + index;
  const { open, world } = p;
  const reader = { ...p.reader, stress: strained ? p.reader.threshold : p.reader.stress };
  const decide = (options: RiskSettings = {}, context = world, opening = open) => {
    const order = pressureDecision(opening, reader, context, seed, { saturation, ...options });
    if (!order) throw Error("Missing order");
    return order;
  };
  const stop: Gate = {
    ...open.gate,
    safety: { by: open.charter.safety, day: open.gate.day, file: open.gate.file, verdict: "stop" },
  };
  const orders = {
    full: decide(),
    noForecast: decide({ forecastWeight: 0 }),
    flat: decide(
      {},
      {
        ...world,
        forecasts: world.forecasts.map((q) => ({ ...q, probability: q.probability - q.drift, drift: 0 })),
      },
    ),
    noDrift: decide({}, { ...world, forecasts: world.forecasts.map((q) => ({ ...q, drift: 0 })) }),
    noPressure: decide({ competitionPressure: false }),
    noService: decide({ serviceCost: false }),
    noBias: decide({ motivated: false }),
    undo: decide({}, { ...world, forecasts: p.undo.alternate[22].forecasts }),
    stopped: decide({}, world, { ...open, gate: stop }),
    dual: decide({}, world, { ...open, charter: { ...open.charter, exception: null } }),
  };
  for (const r of Object.values(orders)) {
    same(r.draw, orders.full.draw);
    same(r.ledger, orders.full.ledger);
  }
  same(orders.undo, orders.noForecast);
  if (
    orders.stopped.released ||
    orders.dual.released ||
    orders.full.urgency < orders.flat.urgency ||
    orders.flat.urgency < orders.noForecast.urgency
  )
    throw Error("Invalid comparison");
  const effects = (["clear", "defect", "severe"] as const).map((condition) => {
    const { aims } = open;
    const r = orders.full;
    const result = settlePressure(r, condition, 27);
    same(settlePressure(r, condition, 26), settlePressure(r, "clear", 26));
    const hidden = settlePressure(r, condition, 27, false);
    same(hidden.ledger, result.ledger);
    if (learnRelease(aims, r, hidden.receipt, 28) || learnRelease(aims, r, result.receipt, 27))
      throw Error("Hidden lesson");
    return { condition, result, lesson: learnRelease(aims, r, result.receipt, 28) };
  });
  return { index, orders, effects };
}
function board(p: Setup) {
  const { gate: g, charter: c } = p.open;
  const file = g.file,
    company = g.company,
    evidence = "independent-record";
  const stop: Gate = { ...g, safety: { file, by: c.safety, verdict: "stop", day: g.day } };
  const opening = path(p, 0, 3, false).orders.stopped.ledger;
  const plan: BoardReview = {
    authority: {
      company,
      file,
      day: 1,
      petitioner: c.executive,
      stopBy: c.safety,
      roster: ["one", "two"],
      reviewer: "independent",
      runwayDays: 2,
      reputation: 3,
    },
    evidence: { company, file, day: 24, by: c.science, id: evidence },
    petition: { file, day: 25, by: c.executive, evidence },
    decision: { file, day: 27, by: "one", countersignedBy: "two", verdict: "reassess", evidence },
    assessment: { file, day: 28, by: "independent", verdict: "clear", evidence },
  };
  const up: BoardReview = {
    ...plan,
    decision: { ...plan.decision!, verdict: "uphold" },
    assessment: undefined,
  };
  const replay = (x: BoardReview) =>
    [23, 24, 25, 26, 27, 28].map((day) => reviewStop(c, stop, opening, x, day));
  const uphold = replay(up),
    reassess = replay(plan);
  same(uphold.slice(0, 4), reassess.slice(0, 4));
  return { plan, uphold, reassess };
}
function study(p: Setup) {
  const blocks = [];
  for (const saturation of [3, 1, 2, 4, 5, 6])
    for (const strained of [false, true]) {
      const runs = Array.from({ length: 64 }, (_, index) => path(p, index, saturation, strained));
      const primary = runs[0];
      const counters = Object.keys(primary.orders).map((name) => {
        const key = name as keyof typeof primary.orders;
        const matched = runs.filter(
          (r) => !r.orders.full.explore && Math.min(r.orders.full.margin, r.orders[key].margin) >= 0.01,
        );
        return {
          arm: key,
          eligible: matched.length,
          onlyFull: matched.filter((r) => r.orders.full.released && !r.orders[key].released).length,
          onlyControl: matched.filter((r) => !r.orders.full.released && r.orders[key].released).length,
        };
      });
      blocks.push({ saturation, strained, primary, counters, ledger: hash(JSON.stringify(runs)) });
    }
  return { blocks, appeal: board(p) };
}
const files = [
  "docs/trial-fifteen.md",
  "scripts/pressure-trial.ts",
  ...["pressure-fixture", "standing-fixture", "rival-fixture"].map((f) => "tests/unit/" + f + ".ts"),
  ...[
    "pressure-decision",
    "rival-reading",
    "launch-pressure",
    "market-discovery",
    "board-review",
    "release-charter",
    "managed-markets",
    "launch-calendar",
    "concern-watch",
    "learning",
    "silence",
    "judge-batches",
  ].map((f) => "lib/rehearsal/" + f + ".ts"),
  ...[
    "ticker/appraisal",
    "ticker/market-stakes",
    "ticker/observatory",
    "characters/concern-evidence",
    "characters/influences",
    "characters/world-cues",
    "bubbles/select",
    "knowledge/timeline",
  ].map((f) => "lib/" + f + ".ts"),
];
try {
  const [mode, pin] = process.argv.slice(2);
  const raw = readFileSync(0, "utf8"),
    setup = prepare(JSON.parse(raw));
  const manifest = {
    parent: hash(raw),
    opening: hash(JSON.stringify(setup)),
    files: Object.fromEntries(files.map((f) => [f, hash(readFileSync(f, "utf8"))])),
  };
  const fingerprint = hash(JSON.stringify(manifest));
  if (mode === "freeze") console.log(JSON.stringify({ manifest, fingerprint }, null, 2));
  else if (mode === "run" && fingerprint === pin)
    console.log(JSON.stringify({ manifest, fingerprint, setup, ...study(setup) }));
  else throw Error("Freeze required");
} catch {
  console.error("Check the private rehearsal parent, freeze and matched controls.");
  process.exitCode = 1;
}
