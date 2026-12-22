// All inputs come from two frozen private files. No live queries.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { deepStrictEqual as same, ok } from "node:assert";
import { type Setup, bookFor } from "../tests/unit/judgment-fixture";
import { auditFocus } from "./focus-audit";
import { serviceDecision, type Channels } from "../lib/rehearsal/service-reading";
import { settlePressure } from "../lib/rehearsal/pressure-decision";
import type { Commitment } from "../lib/rehearsal/commitment-reading";
import type { RiskReceipt } from "../lib/rehearsal/known-risk";
import { realDateOf } from "../lib/knowledge/timeline";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const script = "scripts/service-trial.ts";
const files = [
  script,
  "scripts/focus-audit.ts",
  "lib/rehearsal/service-reading.ts",
  "docs/trial-eighteen.md",
];
const packets = ["officer", "test", "both", "pending", "warning", "adverse"] as const;
const clocks = ["repeat", "normal", "noForecast", "forecastOnly", "quiet"] as const;
const strains = [1, 0.5, 0];
const conditions = ["severe", "defect", "clear"] as const;
const ages = [14, 30, 90, 180];
const switches = ["none", "a", "c", "ac", "m", "am", "cm", "acm"] as const;
type Switch = (typeof switches)[number];
type Packet = (typeof packets)[number];
type Clock = (typeof clocks)[number];
type Order = NonNullable<ReturnType<typeof serviceDecision>>;
type World = Setup["world"];
type Parent = {
  schedule: World[];
  manifest: { files: Record<string, string>; parent: string };
  fingerprint: string;
};
const flags = (s: Switch): Channels => ({
  action: s.includes("a"),
  calibration: s.includes("c"),
  meaning: s.includes("m"),
});
function check(parent: Parent, raw: string) {
  same(parent.manifest.parent, hash(raw));
  same(parent.fingerprint, hash(JSON.stringify(parent.manifest)));
  for (const [file, pin] of Object.entries(parent.manifest.files)) {
    ok(/^(docs|scripts|tests|lib)\/[a-z0-9/-]+\.(ts|md)$/.test(file));
    same(hash(readFileSync(file, "utf8")), pin);
  }
  const archive = JSON.parse(raw);
  const setup: Setup = archive.setup;
  same(hash(JSON.stringify({ setup, undo: archive.undo })), archive.manifest.opening);
  const anchor = setup.fixture.viewer.anchor,
    d = setup.open.gate.day;
  for (const [i, w] of parent.schedule.entries()) {
    const next = d + 4 + ages[i];
    same(w.lastOwnRelease, realDateOf(d, anchor));
    same(w.asOf, realDateOf(next - 1, anchor));
    ok(w.confirmed.every((x) => x.day < next && x.date <= w.asOf && x.date > w.lastOwnRelease!));
    ok(w.forecasts.every((x) => x.date <= w.asOf && x.date > w.lastOwnRelease!));
  }
  return { setup, prior: auditFocus(parent) };
}
function pressure(world: World, clock: Clock) {
  return {
    ...world,
    confirmed: clock === "quiet" || clock === "forecastOnly" ? [] : world.confirmed,
    forecasts: clock === "quiet" || clock === "noForecast" ? [] : world.forecasts,
  };
}
function evidence(p: Setup, name: Packet) {
  const status = bookFor(p, name === "warning" ? "warning" : "reassurance").receipts[0];
  const test: RiskReceipt = {
    ...status,
    by: "independent-reviewer",
    source: "independent-test",
    kind: "finding",
    signal: name === "adverse" ? "warning" : "reassurance",
  };
  if (name === "pending") return [];
  if (name === "both") return [status, test];
  return name === "test" || name === "adverse" ? [test] : [status];
}
function commitments(p: Setup): Commitment[] {
  const { competition, service, control, evidence } = p.open.aims;
  const who = { actor: p.reader.id, film: p.fixture.viewer.film, day: 1 };
  return [
    { ...who, source: "service", weight: service, threat: "unmapped" },
    { ...who, source: "competition", weight: competition, threat: "delay" },
    { ...who, source: "control", weight: control, threat: "action" },
    { ...who, source: "evidence", weight: evidence, threat: "action" },
  ];
}
const short = (o: Order) => ({
  decision: o.decision,
  margin: o.margin,
  risk: o.perspective.perceived,
  focus: o.assessment.focus.threat,
  scores: o.scores,
});
const verdict = (x: Order, y: Order) =>
  x.explore || y.explore
    ? "exploration"
    : Math.min(x.margin, y.margin) < 0.01
      ? "fragile"
      : x.decision === y.decision
        ? "same"
        : "changed";
function replay(p: Setup, schedule: World[], packet: Packet, clock: Clock, strain: number) {
  const { open } = p;
  const reader = {
    ...p.reader,
    stress: p.reader.restStress + strain * (p.reader.threshold - p.reader.restStress),
  };
  const common = { film: p.fixture.viewer.film, priorities: commitments(p), flexible: "service" };
  const settings = { saturation: clock === "normal" ? 3 : 1 };
  const intake = { ...common, receipts: evidence(p, packet) };
  const first = (i: number) =>
    serviceDecision(open, reader, pressure(p.world, clock), "release-test-v1/" + i, intake, settings)!;
  const zero = first(0);
  const openings = Array.from({ length: 64 }, (_, i) => first(i));
  const valid = (o: Order) => o.released && !o.explore && o.margin >= 0.01;
  const base = {
    packet,
    clock,
    strain,
    first: short(zero),
    assessment: zero.assessment,
    explore: zero.explore,
    pressure: zero.urgency,
    eligible: openings.filter(valid).length,
  };
  // Do not replace an unavailable primary with an exploratory exception.
  if (!valid(zero)) return { ...base, rows: [] };
  const rows = [];
  for (const condition of conditions) {
    const due = zero.day + 4;
    const settled = settlePressure(zero, condition, due),
      silent = settlePressure(zero, condition, due, false);
    same(silent.ledger, settled.ledger);
    same(silent.receipt, undefined);
    for (const [j, age] of ages.entries()) {
      const day = due + age,
        file = "new-review",
        world = pressure(schedule[j], clock);
      const next = {
        ...open,
        balance: settled.ledger,
        gate: {
          ...open.gate,
          file,
          day,
          deadline: day + 1,
          ready: { file, by: open.charter.science, day: day - 1 },
          slip: { ...open.gate.slip, file, day: day - 1, received: day },
        },
      };
      const receipts = evidence({ ...p, open: next }, packet);
      ok(receipts.every((r) => r.file === file && r.received < day && r.issued > due));
      let example,
        eligible = 0;
      const changed = { joint: 0, meaningOnly: 0, incremental: 0, actionOnly: 0, calibrationOnly: 0 };
      const stream = createHash("sha256");
      for (const [index, decision] of openings.entries()) {
        if (!valid(decision)) continue;
        same(settlePressure(decision, condition, due), settled);
        same(settlePressure(decision, condition, due, false), silent);
        const seed = "consequence-memory-v1/" + index;
        const call = (s: Switch, copy = true) => {
          const result = copy ? settled : silent;
          const notice = result.receipt
            ? { ...result.receipt, film: common.film, company: decision.company }
            : undefined;
          return serviceDecision(
            { ...next, balance: result.ledger },
            reader,
            world,
            seed,
            { ...common, receipts, earlier: { open, decision, notice } },
            settings,
            flags(s),
          )!;
        };
        const arms = Object.fromEntries(switches.map((s) => [s, call(s)])) as Record<Switch, Order>;
        same(call("acm", false), arms.none);
        for (const s of switches) {
          const o = arms[s],
            base = arms.none;
          same(o.draw, base.draw);
          same(o.urgency, base.urgency);
          same(o.feasibility, true);
          same(o.assessment.evidence, base.assessment.evidence);
          same(o.scores.confront, base.scores.confront);
          same(o.scores.verify, base.scores.verify);
          same(o.assessment.focus, flags(s).meaning ? arms.m.assessment.focus : base.assessment.focus);
          same(o.assessment.change, flags(s).action ? arms.a.assessment.change : 0);
          same(o.assessment.correction, flags(s).calibration ? arms.c.assessment.correction : 0);
        }
        same(
          arms.acm.perspective.perceived,
          Math.max(arms.c.perspective.perceived, arms.m.perspective.perceived),
        );
        const results = {
          joint: verdict(arms.none, arms.acm),
          meaningOnly: verdict(arms.none, arms.m),
          incremental: verdict(arms.ac, arms.acm),
          actionOnly: verdict(arms.none, arms.a),
          calibrationOnly: verdict(arms.none, arms.c),
        };
        if (!arms.none.explore) eligible++;
        for (const k of Object.keys(results) as (keyof typeof results)[])
          if (results[k] === "changed") changed[k]++;
        const record = {
          index,
          draw: arms.none.draw,
          explore: arms.none.explore,
          results,
          arms: Object.fromEntries(switches.map((s) => [s, short(arms[s])])),
        };
        if (!index) example = { ...record, assessment: arms.acm.assessment, pressure: arms.acm.urgency };
        stream.update(JSON.stringify(record) + "\n");
      }
      ok(example);
      rows.push({ condition, age, example, eligible, changed, digest: stream.digest("hex") });
    }
  }
  return { ...base, rows };
}
try {
  const [mode, base, pin] = process.argv.slice(2);
  const raw = readFileSync(0, "utf8"),
    earlier = readFileSync(base, "utf8");
  const parent: Parent = JSON.parse(raw);
  const { setup, prior } = check(parent, earlier);
  const manifest = {
    parent: hash(raw),
    packets,
    clocks,
    strains,
    ages,
    conditions,
    switches,
    files: Object.fromEntries(files.map((f) => [f, hash(readFileSync(f, "utf8"))])),
  };
  const fingerprint = hash(JSON.stringify(manifest));
  if (mode === "freeze") console.log(JSON.stringify({ manifest, fingerprint, prior }, null, 2));
  else if (mode === "run" && fingerprint === pin) {
    const baseline = serviceDecision(setup.open, setup.reader, setup.world, "release-test-v1/0", {
      film: setup.fixture.viewer.film,
      priorities: commitments(setup),
      flexible: "service",
      receipts: [],
    })!;
    const rows = [];
    for (const packet of packets)
      for (const clock of clocks)
        for (const strain of strains) rows.push(replay(setup, parent.schedule, packet, clock, strain));
    console.log(JSON.stringify({ manifest, fingerprint, prior, baseline: short(baseline), rows }));
  } else throw Error("Missing matching freeze");
} catch (e) {
  console.error("Check inputs, earlier file digests and matched replays.", e instanceof Error ? e.name : "");
  process.exitCode = 1;
}
