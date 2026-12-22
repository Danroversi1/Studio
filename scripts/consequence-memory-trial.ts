// Replay from a frozen private Trial 16 output on stdin. No network, writes or provider calls.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { deepStrictEqual as same, ok } from "node:assert";
import { realDateOf } from "../lib/knowledge/timeline";
import { evidenceDecision, experience } from "../lib/rehearsal/evidence-decision";
import type { RiskReceipt } from "../lib/rehearsal/known-risk";
import type { Commitment } from "../lib/rehearsal/commitment-reading";
import { learnFromRelease, reconsider } from "../lib/rehearsal/release-memory";
import { perceivedRisk } from "../lib/rehearsal/commitment-reading";
import { settlePressure, pressureDecision } from "../lib/rehearsal/pressure-decision";
import type { Condition } from "../lib/rehearsal/release-charter";
import { bookFor, variants, type Setup, type Variant } from "../tests/unit/judgment-fixture";
import { marketLog } from "../lib/rehearsal/market-log";
import { scopedMarkets } from "../lib/rehearsal/scoped-markets";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
type Earlier = NonNullable<ReturnType<typeof evidenceDecision>>;
type Order = NonNullable<ReturnType<typeof reconsider>>;
type Parent = {
  manifest: { files: Record<string, string>; opening: string };
  fingerprint: string;
  setup: Setup;
  undo: unknown;
  blocks: { variant: Variant; saturation: number; strained: boolean; primary: { x: Earlier } }[];
};
const cases = {
  conditions: ["severe", "defect", "clear"],
  ages: [14, 30, 90, 180],
  interpretations: ["protect", "deliver"],
  packets: ["test", "pending", "officer", "warning", "adverse", "both"],
  cycles: ["repeat", "normal", "noForecast", "forecastOnly", "quiet"],
} as const;
type Packet = (typeof cases.packets)[number];
type Cycle = (typeof cases.cycles)[number];
type Interpretation = (typeof cases.interpretations)[number];
function prepare(p: Parent) {
  same(hash(JSON.stringify(p.manifest)), p.fingerprint);
  same(hash(JSON.stringify({ setup: p.setup, undo: p.undo })), p.manifest.opening);
  for (const [file, h] of Object.entries(p.manifest.files)) {
    ok(/^(lib|tests|scripts|docs)\/[a-z0-9/-]+\.(ts|md)$/.test(file));
    same(hash(readFileSync(file, "utf8")), h);
  }
  const { open, reader, world, fixture } = p.setup;
  const hot = { ...reader, stress: reader.threshold };
  const seed = "release-test-v1/0";
  const expected = new Set<string>();
  for (const packet of variants)
    for (let sat = 1; sat <= 6; sat++)
      for (const strain of [true, false]) expected.add([packet, sat, strain].join("/"));
  for (const r of p.blocks) {
    ok(expected.delete([r.variant, r.saturation, r.strained].join("/")));
    // Require identical serialized orders. The parent JSON represents negative zero as zero.
    same(
      JSON.stringify(
        evidenceDecision(open, r.strained ? hot : reader, world, seed, bookFor(p.setup, r.variant), {
          saturation: r.saturation,
        }),
      ),
      JSON.stringify(r.primary.x),
    );
  }
  same(expected.size, 0);
  const primary = p.blocks.find((b) => b.variant === "pending" && !b.strained && b.saturation === 3)!.primary
    .x;
  const branch = p.blocks.find((b) => b.variant === "reassurance" && b.strained && b.saturation === 1)!
    .primary.x;
  ok(!primary.released && branch.released && !branch.explore && branch.margin >= 0.01);
  const { input } = fixture;
  const addition = scopedMarkets(input, 18).history.find((x) => x.market === "m" && x.action === "add")!;
  const extra = { ...input.conflicts[0], ref: "scheduling", observed: 20, recorded: 20 };
  const conflicts = [...input.conflicts, extra];
  const names: Record<string, string> = {
    "next-window": "Next release window",
    scheduling: "Weekly schedule",
    "performance-review": "Benchmark review",
  };
  const log = marketLog(
    {
      ...input,
      conflicts,
      commands: [
        { type: "undo", film: input.film, market: "m", entry: addition.entry, observed: 18, recorded: 18 },
      ],
    },
    23,
    conflicts.map((c) => ({ ...c, name: names[c.ref] ?? c.ref })),
  );
  return { primary, branch, log, hot };
}
function priorities(p: Setup, interpretation: Interpretation): Commitment[] {
  const owner = { film: p.fixture.viewer.film, actor: p.reader.id, day: 1 };
  const { competition, control, evidence, service } = p.open.aims;
  return [
    { ...owner, source: "competition", weight: competition, threat: "delay" },
    { ...owner, source: "control", weight: control, threat: "action" },
    { ...owner, source: "evidence", weight: evidence, threat: "action" },
    {
      ...owner,
      source: "service",
      weight: service,
      threat: interpretation === "deliver" ? "delay" : "action",
    },
  ];
}
// Fresh fictional observations in each independent sensitivity case.
// Shift release and observation dates together, including the quote deadline.
// No actual event or contract identifier is carried into the second window.
function repeat(p: Setup, day: number, cycle: Cycle) {
  const anchor = p.fixture.viewer.anchor;
  const offset = day - p.open.gate.day;
  const move = (iso: string) => realDateOf(offset + 1, iso);
  const confirmed = p.world.confirmed.map((x) => ({
    ...x,
    event: x.event + "/next",
    product: x.product + "/next",
    date: move(x.date),
    day: x.day + offset,
  }));
  const forecasts = p.world.forecasts.map((x) => ({
    ...x,
    event: x.event + "/next",
    source: x.source + "/next",
    date: move(x.date),
    deadline: move(x.deadline),
  }));
  const asOf = realDateOf(day - 1, anchor),
    lastOwnRelease = realDateOf(p.open.gate.day, anchor);
  ok(
    confirmed.every((x) => x.day < day && x.date <= asOf && x.date > lastOwnRelease) &&
      forecasts.every((x) => x.date <= asOf && x.date > lastOwnRelease),
  );
  return {
    confirmed: cycle === "forecastOnly" || cycle === "quiet" ? [] : confirmed,
    forecasts: cycle === "quiet" || cycle === "noForecast" ? [] : forecasts,
    asOf,
    lastOwnRelease,
  };
}
function packet(p: Setup, key: Packet) {
  const note = bookFor(p, key === "warning" ? "warning" : "reassurance").receipts[0];
  const test: RiskReceipt = {
    ...note,
    kind: "finding",
    by: "independent-reviewer",
    source: "independent-test",
    signal: key === "adverse" ? "warning" : "reassurance",
  };
  if (key === "pending") return [];
  if (key === "both") return [test, note];
  return key === "test" || key === "adverse" ? [test] : [note];
}
const short = (o: Order) => ({
  decision: o.decision,
  margin: o.margin,
  perceived: o.assessment.perceived,
  correction: o.assessment.memory.correction,
  scores: o.scores,
});
const robust = (a: Order, b: Order) => !a.explore && !b.explore && Math.min(a.margin, b.margin) >= 0.01;
function status(a: Order, b: Order) {
  if (a.explore || b.explore) return "exploration";
  if (!robust(a, b)) return "fragile";
  return a.decision === b.decision ? "same" : "changed";
}
function initial(p: Setup, hot: Setup["reader"]) {
  const rows = [];
  for (const interpretation of cases.interpretations)
    for (const variant of ["pending", "officer", "test", "warning"] as const)
      for (const symmetric of [false, true]) {
        const inbox = {
          film: p.fixture.viewer.film,
          priorities: priorities(p, interpretation),
          receipts: packet(p, variant),
        };
        const o = reconsider(p.open, hot, p.world, "release-test-v1/0", inbox, { saturation: 1, symmetric })!;
        rows.push({
          interpretation,
          variant,
          symmetric,
          focus: o.assessment.focus.threat,
          risk: o.assessment.evidence.risk,
          ...short(o),
        });
      }
  return rows;
}
function run(p: Setup, prepared: ReturnType<typeof prepare>) {
  const { branch, hot } = prepared;
  const rows = [];
  const schedule = cases.ages.map((age) => repeat(p, branch.day + 4 + age, "repeat"));
  const copies = [];
  for (const condition of cases.conditions) {
    const signed = settlePressure(branch, condition, branch.day + 4);
    const withheld = settlePressure(branch, condition, branch.day + 4, false);
    same(signed.ledger, withheld.ledger);
    same(withheld.receipt, undefined);
    const notice = { ...signed.receipt!, film: branch.reading.film, company: branch.reading.company };
    same(learnFromRelease(p.open, branch, notice, notice.day), undefined);
    const prior = experience(p.open, branch, notice, notice.day + 1)!;
    const learning = learnFromRelease(p.open, branch, notice, notice.day + 1)!;
    same(learning.action, prior.action);
    copies.push({ notice, ledger: signed.ledger, learning });
    for (const age of cases.ages) {
      const day = notice.day + age,
        file = "new-review";
      const open = {
        ...p.open,
        balance: signed.ledger,
        gate: {
          ...p.open.gate,
          day,
          file,
          deadline: day + 1,
          ready: { file, by: p.open.charter.science, day: day - 1 },
          slip: { ...p.open.gate.slip, file, day: day - 1, received: day },
        },
      };
      for (const interpretation of cases.interpretations)
        for (const variant of cases.packets)
          for (const cycle of cases.cycles) {
            const world = repeat(p, day, cycle),
              saturation = cycle === "normal" ? 3 : 1;
            const inbox = {
              film: notice.film,
              priorities: priorities(p, interpretation),
              receipts: packet({ ...p, open }, variant),
            };
            const before = open.aims,
              after = { ...before, prior: { ...before.prior, escalate: learning.action.after } };
            const scores = { joint: 0, calibration: 0, additional: 0, action: 0 };
            let eligible = 0,
              example,
              first;
            const digest = createHash("sha256");
            for (let index = 0; index < 64; index++) {
              const seed = "consequence-memory-v1/" + index;
              const replay = (action: boolean, memory: boolean, life: 90 | 120 | 180 = 120) => {
                const o = reconsider(
                  { ...open, aims: action ? after : before },
                  hot,
                  world,
                  seed,
                  { ...inbox, memory: memory && learning.memory ? [learning.memory] : [] },
                  { saturation, severeHalfLife: life },
                )!;
                ok(o.feasibility);
                return o;
              };
              const none = replay(false, false),
                action = replay(true, false),
                risk = replay(false, true),
                both = replay(true, true);
              const missing = learnFromRelease(p.open, branch, withheld.receipt, day);
              const noCopy = reconsider(
                {
                  ...open,
                  balance: withheld.ledger,
                  aims: missing
                    ? { ...before, prior: { ...before.prior, escalate: missing.action.after } }
                    : before,
                },
                hot,
                world,
                seed,
                { ...inbox, memory: missing?.memory ? [missing.memory] : [] },
                { saturation },
              )!;
              same(missing, undefined);
              same(noCopy, none);
              for (const arm of [action, risk, both]) {
                same(none.draw, arm.draw);
                same(none.urgency, arm.urgency);
                same(none.assessment.evidence.risk, arm.assessment.evidence.risk);
                same(none.scores.confront, arm.scores.confront);
              }
              same(action.assessment, none.assessment);
              same(both.assessment, risk.assessment);
              const verdicts = {
                joint: status(none, both),
                calibration: status(none, risk),
                additional: status(action, both),
                action: status(none, action),
              };
              const trace = {
                index,
                draw: none.draw,
                explore: none.explore,
                none: short(none),
                action: short(action),
                risk: short(risk),
                both: short(both),
                verdicts,
              };
              digest.update(JSON.stringify(trace) + "\n");
              if (!index || (!example && !none.explore)) {
                const legacyCorrection = prior.calibration ? -prior.calibration.delta * 2 ** (-age / 14) : 0;
                const legacyRisk = perceivedRisk(
                  none.assessment.evidence.risk,
                  none.assessment.focus.threat,
                  none.assessment.strain,
                  legacyCorrection,
                );
                const legacy = pressureDecision({ ...open, aims: after }, hot, world, seed, {
                  saturation,
                  motivated: false,
                  risk: legacyRisk,
                })!;
                same(legacy.draw, none.draw);
                const entry = {
                  ...trace,
                  urgency: none.urgency,
                  evidence: none.assessment.evidence,
                  focus: none.assessment.focus,
                  shortLife: short(replay(true, true, 90)),
                  longLife: short(replay(true, true, 180)),
                  legacy: {
                    decision: legacy.decision,
                    margin: legacy.margin,
                    perceived: legacyRisk,
                    correction: legacyCorrection,
                    scores: legacy.scores,
                  },
                };
                if (!index) first = entry;
                if (!example && !none.explore) example = entry;
              }
              if (!none.explore) eligible++;
              for (const k of Object.keys(scores) as (keyof typeof scores)[])
                if (verdicts[k] === "changed") scores[k]++;
            }
            ok(first && example);
            rows.push({
              condition,
              age,
              interpretation,
              variant,
              cycle,
              eligible,
              scores,
              first,
              example,
              ledger: digest.digest("hex"),
            });
          }
    }
  }
  return { replay: prepared, initial: initial(p, hot), schedule, copies, rows };
}
const files = [
  "docs/trial-seventeen.md",
  "scripts/consequence-memory-trial.ts",
  "tests/unit/judgment-fixture.ts",
  ...[
    "market-log",
    "scoped-markets",
    "market-discovery",
    "release-memory",
    "commitment-reading",
    "known-risk",
    "evidence-decision",
    "release-charter",
    "pressure-decision",
    "launch-pressure",
    "learning",
    "silence",
  ].map((f) => "lib/rehearsal/" + f + ".ts"),
  "lib/knowledge/timeline.ts",
];
try {
  const [mode, pin] = process.argv.slice(2);
  const raw = readFileSync(0, "utf8"),
    p: Parent = JSON.parse(raw),
    prepared = prepare(p);
  const manifest = {
    parent: hash(raw),
    cases,
    files: Object.fromEntries(files.map((f) => [f, hash(readFileSync(f, "utf8"))])),
  };
  const fingerprint = hash(JSON.stringify(manifest));
  if (mode === "freeze") console.log(JSON.stringify({ manifest, fingerprint }, null, 2));
  else if (mode === "run" && pin === fingerprint)
    console.log(JSON.stringify({ manifest, fingerprint, ...run(p.setup, prepared) }));
  else throw Error("Expected matching freeze");
} catch (error) {
  console.error(
    "Could not verify the opening, protocol or controls.",
    error instanceof Error ? error.name : "",
  );
  process.exitCode = 1;
}
