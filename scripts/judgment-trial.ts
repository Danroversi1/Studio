import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { deepStrictEqual as same, ok } from "node:assert";
import { type Setup, bookFor, type Variant, variants } from "../tests/unit/judgment-fixture";
import { evidenceDecision, experience, type ReadingOptions } from "../lib/rehearsal/evidence-decision";
import { settlePressure, pressureDecision } from "../lib/rehearsal/pressure-decision";
import { scopedMarkets, readScopedRivals } from "../lib/rehearsal/scoped-markets";
import { type Discovery, type Command } from "../lib/rehearsal/market-discovery";
import { realDateOf } from "../lib/knowledge/timeline";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
type Order = NonNullable<ReturnType<typeof evidenceDecision>>;
type Parent = {
  setup: Setup;
  manifest: { opening: string; files: Record<string, string> };
  fingerprint: string;
  blocks: {
    saturation: number;
    strained: boolean;
    primary: { orders: { full: ReturnType<typeof pressureDecision> } };
  }[];
};
const strict = (x: Order, y: Order) => !x.explore && !y.explore && Math.min(x.margin, y.margin) >= 0.01;
const brief = (x: Order) => ({
  action: x.action,
  margin: x.margin,
  perceived: x.reading.perceived,
  pressure: x.urgency,
  penalty: x.perspective.penalty,
  delay: x.delay,
  scores: x.scores,
});
function listExercise(p: Setup) {
  const { input, viewer, attention } = p.fixture;
  // A second need for the very same contract arrives after a removal.
  const next = { ...input.conflicts[0], ref: "scheduling", observed: 20, recorded: 20 };
  const world = { ...input, conflicts: [...input.conflicts, next] };
  const reader = {
    ...viewer,
    interests: [...viewer.interests, { ...viewer.interests[0], ref: next.ref, day: 20 }],
  };
  const addition = scopedMarkets(world, 18).history.find((h) => h.market === "m" && h.action === "add")!;
  const common = { film: world.film, market: "m", observed: 18, recorded: 18 };
  const undo: Command = { ...common, type: "undo", entry: addition.entry };
  const run = (commands: Command[]) => {
    const replay: Discovery = { ...world, commands };
    const list = scopedMarkets(replay, 30);
    const prices = [9, 14, 19, 23].map((d) =>
      readScopedRivals(
        replay,
        reader,
        d,
        attention.filter((a) => a.day === d && a.origin === "watch").length,
      ),
    );
    return { history: list.history, refusals: list.refusals, prices };
  };
  const baseline = run([]),
    scoped = run([undo]),
    permanent = run([{ ...common, type: "remove" }]),
    stale = run([{ ...undo, entry: "replaced" }]);
  for (const replay of [scoped, permanent, stale])
    same(replay.prices.slice(0, 2), baseline.prices.slice(0, 2));
  same(stale.prices, baseline.prices);
  same(stale.refusals.length, 1);
  same(
    scoped.prices.map((x) => x.forecasts.length),
    [1, 1, 0, 1],
  );
  same(
    permanent.prices.map((x) => x.forecasts.length),
    [1, 1, 0, 0],
  );
  same(
    scoped.prices[3].readings.map((r) => r.ref),
    [next.ref],
  );
  const moodAdd = scopedMarkets(input, 13).history.find((h) => h.market === "bench" && h.action === "add")!;
  const mute = {
    ...input,
    commands: [{ ...undo, market: "bench", observed: 15, recorded: 15, entry: moodAdd.entry }],
  };
  const before = readScopedRivals(input, viewer, 15),
    after = readScopedRivals(mute, viewer, 15);
  ok(before.stress > 0 && !after.stress);
  same(readScopedRivals(input, viewer, 14), readScopedRivals(mute, viewer, 14));
  return {
    baseline,
    scoped,
    permanent,
    stale,
    mood: { before, after, log: scopedMarkets(mute, 23).history },
  };
}
function prepare(input: Parent) {
  same(input.fingerprint, hash(JSON.stringify(input.manifest)));
  same(input.manifest.opening, hash(JSON.stringify(input.setup)));
  for (const [file, h] of Object.entries(input.manifest.files)) {
    if (
      !/^(lib|tests|scripts|docs)\/[a-z0-9/-]+\.(ts|md)$/.test(file) ||
      hash(readFileSync(file, "utf8")) !== h
    )
      throw Error("Missing frozen inputs");
  }
  const { open, reader, world, fixture } = input.setup;
  const setup = { open, reader, world, fixture };
  same(world.forecasts, readScopedRivals(fixture.input, fixture.viewer, open.gate.day).forecasts);
  for (const row of input.blocks) {
    same(
      pressureDecision(
        open,
        { ...reader, stress: row.strained ? reader.threshold : reader.stress },
        world,
        "release-test-v1/0",
        { saturation: row.saturation },
      ),
      row.primary.orders.full,
    );
  }
  return { setup, undo: listExercise(setup) };
}
function follow(p: Setup, x: Order, index: number, saturation: number) {
  if (!x.released) return;
  const { open, reader, world } = p;
  const actual = settlePressure(x, "severe", 27),
    held = settlePressure(x, "severe", 27, false);
  same(actual.ledger, held.ledger);
  same(held.receipt, undefined);
  const receipt = { ...actual.receipt!, film: x.reading.film, company: x.reading.company };
  same(experience(open, x, receipt, 27), undefined);
  same(experience(open, x, undefined, 28), undefined);
  const learned = experience(open, x, receipt, 28)!;
  // A separately labelled exercise after the first launch. No added rival
  // or reopened market, no reuse of the previous file's safety report.
  const day = 29,
    file = "other-file";
  const next = {
    ...open,
    balance: actual.ledger,
    gate: {
      ...open.gate,
      day,
      file,
      deadline: 30,
      ready: { file, by: open.charter.science, day: 28 },
      slip: { ...open.gate.slip, file, day: 28, received: 29 },
    },
  };
  const future = {
    ...world,
    lastOwnRelease: realDateOf(x.day, p.fixture.viewer.anchor),
    asOf: realDateOf(28, p.fixture.viewer.anchor),
    forecasts: [],
  };
  function replay(prior: boolean, memory: boolean) {
    const aims = prior
      ? { ...open.aims, prior: { ...open.aims.prior, escalate: learned.action.after } }
      : open.aims;
    const book = bookFor({ ...p, open: next }, "pending", x.reading.focus);
    const result = evidenceDecision(
      { ...next, aims },
      { ...reader, stress: x.perspective.stress },
      future,
      "judgment-return-v1/" + index,
      { ...book, memory: memory && learned.calibration ? [learned.calibration] : [] },
      { saturation },
    )!;
    same(result.urgency, 0);
    same(result.reading.evidence.trace.length, 0);
    return result;
  }
  const both = replay(true, true),
    none = replay(false, false),
    action = replay(true, false),
    memory = replay(false, true);
  for (const o of [none, action, memory]) same(o.draw, both.draw);
  same(none.reading.perceived, action.reading.perceived);
  same(memory.reading.perceived, both.reading.perceived);
  return {
    learned,
    both: brief(both),
    none: brief(none),
    action: brief(action),
    memory: brief(memory),
    deliberate: strict(both, action),
    changes: strict(both, action) && both.action !== action.action,
  };
}
function block(p: Setup, saturation: number, strained: boolean, variant: Variant) {
  const { world, open } = p,
    reader = { ...p.reader, stress: strained ? p.reader.threshold : p.reader.stress };
  let primary,
    example,
    deliberate = 0,
    exceptions = 0,
    eligible = 0,
    corrected = 0,
    laterChanges = 0;
  const ledger = createHash("sha256");
  const switches: Record<string, { eligible: number; different: number }> = {};
  for (let index = 0; index < 64; index++) {
    const seed = "release-test-v1/" + index;
    const run = (
      settings: ReadingOptions = {},
      focus: "competition" | "safety" | "neutral" = "competition",
      evidence = variant,
    ) =>
      evidenceDecision(open, reader, world, seed, bookFor(p, evidence, focus), { saturation, ...settings })!;
    const x = run();
    const sameBook = bookFor(p, variant);
    const noOfficer = evidenceDecision(
      open,
      reader,
      world,
      seed,
      { ...sameBook, receipts: sameBook.receipts.filter((r) => r.kind !== "report") },
      { saturation },
    )!;
    const controls = {
      withoutDelay: run({ pressure: false }),
      withoutBias: run({ bias: false }),
      neither: run({ pressure: false, bias: false }),
      withoutForecast: run({ forecastWeight: 0 }),
      withoutReport: noOfficer,
      withoutEvidence: run({}, "competition", "pending"),
      safety: run({}, "safety"),
      neutral: run({}, "neutral"),
    };
    same(x.reading, controls.withoutDelay.reading);
    same(x.scores.escalate, controls.withoutDelay.scores.escalate);
    same(x.scores.confront, controls.withoutBias.scores.confront);
    same(controls.neutral.scores, controls.withoutBias.scores);
    same(x.reading.perceived, controls.withoutForecast.reading.perceived);
    for (const [name, arm] of Object.entries(controls)) {
      same(x.draw, arm.draw);
      const row = (switches[name] ??= { eligible: 0, different: 0 });
      if (strict(x, arm)) {
        row.eligible++;
        if (x.action !== arm.action) row.different++;
      }
    }
    const later = follow(p, x, index, saturation);
    if (!x.explore && x.margin >= 0.01) {
      deliberate++;
      if (x.released) {
        exceptions++;
        if (later?.deliberate) {
          eligible++;
          if (later.learned.calibration && later.both.perceived > later.action.perceived) corrected++;
          if (later.changes) laterChanges++;
        }
      }
    }
    const record = {
      index,
      x,
      controls: Object.fromEntries(Object.entries(controls).map(([name, o]) => [name, brief(o)])),
      later,
    };
    ledger.update(JSON.stringify(record) + "\n");
    if (index === 0) primary = record;
    if (!example && !x.explore && x.margin >= 0.01 && later?.deliberate && later.learned.calibration)
      example = index;
  }
  return {
    saturation,
    strained,
    variant,
    primary,
    example,
    deliberate,
    exceptions,
    eligible,
    corrected,
    laterChanges,
    switches,
    ledger: ledger.digest("hex"),
  };
}
const files = [
  "docs/trial-sixteen.md",
  "tests/unit/judgment-fixture.ts",
  "scripts/judgment-trial.ts",
  ...["scoped-markets", "known-risk", "evidence-decision"].map((f) => "lib/rehearsal/" + f + ".ts"),
];
try {
  const raw = readFileSync(0, "utf8"),
    [mode, pin] = process.argv.slice(2);
  const prepared = prepare(JSON.parse(raw));
  const manifest = {
    parent: hash(raw),
    opening: hash(JSON.stringify(prepared)),
    files: Object.fromEntries(files.map((f) => [f, hash(readFileSync(f, "utf8"))])),
  };
  const fingerprint = hash(JSON.stringify(manifest));
  if (mode === "freeze") console.log(JSON.stringify({ manifest, fingerprint }, null, 2));
  else if (mode === "run" && fingerprint === pin) {
    const blocks = [];
    for (const variant of variants)
      for (const saturation of [3, 1, 2, 4, 5, 6])
        for (const strained of [false, true])
          blocks.push(block(prepared.setup, saturation, strained, variant));
    console.log(JSON.stringify({ manifest, fingerprint, ...prepared, blocks }));
  } else throw Error("Expected matching fingerprint");
} catch (err) {
  console.error(
    "Check the parent, matched controls and protocol.",
    err instanceof Error && err.name === "AssertionError" ? "Comparison failed." : "",
  );
  process.exitCode = 1;
}
