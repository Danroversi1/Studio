// Offline only. The prior audit is a private file, never a server action.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { regimes, sampleSize, type Practice, type Regime } from "../lib/rehearsal/report-practice";
import { sweep } from "../lib/rehearsal/trial-ten";
import { retentionAt } from "../lib/rehearsal/retention";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const list = (v: number[]) => [...new Set(v)].sort((a, b) => a - b);
const files = [
  "docs/trial-eleven.md",
  "scripts/retention-trial.ts",
  ...["retention", "trial-ten", "report-practice", "learning"].map((n) => "lib/rehearsal/" + n + ".ts"),
];
type Sweep = ReturnType<typeof sweep>;
type Archive = {
  frozen: {
    fingerprint: string;
    manifest: { sources: Record<string, string>; cases: { copy: boolean; opening: Practice }[] };
  };
  results: { fingerprint: string; cases: { copy: boolean; results: Sweep[] }[] };
};
function study(o: Practice, regime: Regime, archived?: Sweep) {
  const blocks = archived ? [0] : [1, 2, 3, 4];
  const results = blocks.map((block) => {
    const world = block ? { ...o, report: JSON.stringify(["return-calendar-v1", block, o.report]) } : o;
    const result = sweep(world, regime);
    if (archived && !same(result, archived)) throw Error("Changed parent ledger");
    const rows = result.passed.map((index) => {
      const v = retentionAt(world, index, regime);
      if (!v) throw Error("Missing switch");
      return { ...v, index: Math.max(0, block - 1) * sampleSize + index };
    });
    return { block, result, rows };
  });
  const rows = results.flatMap((r) => r.rows);
  const reversed = rows.filter((r) => r.reason === "reversed");
  const counts = (items: typeof rows) => ({
    paths: items.length,
    calendars: list(items.map((r) => Math.floor(r.index / 64))),
    streams: list(items.map((r) => r.index % 64)),
  });
  return {
    regime,
    primary: results[0].result.primary,
    total: blocks.length * sampleSize,
    changes: results.reduce((s, b) => s + b.result.changes, 0),
    strict: counts(rows),
    narrow: rows.filter((r) => r.margin < 0.01).length,
    nextOpportunity: rows.filter((r) => r.first).length,
    repeated: rows.filter((r) => r.repeated).length,
    unreceived: rows.filter((r) => !r.outcome).length,
    usable: rows.filter((r) => r.outcome?.usable).length,
    setbacks: rows.filter((r) => r.setback).length,
    weakened: rows.filter((r) => r.weakened).length,
    creditUnavailable: rows.filter((r) => r.outcome && !r.credit).length,
    postLoss: rows.filter((r) => r.weakened && r.next).length,
    priorReturn: rows.filter((r) => r.weakened && r.early).length,
    reversed: counts(reversed),
    ledgers: results.map((b) => b.result.ledger),
    rows,
  };
}

function run(input: Archive) {
  const { frozen, results } = input;
  if (
    hash(JSON.stringify(frozen.manifest)) !== frozen.fingerprint ||
    results.fingerprint !== frozen.fingerprint ||
    frozen.manifest.cases.length !== 2 ||
    results.cases.length !== 2
  )
    throw Error("Changed parent");
  for (const file of files.slice(-3))
    if (hash(readFileSync(file, "utf8")) !== frozen.manifest.sources[file]) throw Error("Changed rules");
  const cases = frozen.manifest.cases.map(({ opening, copy }, i) => {
    const prior = results.cases[i];
    if (copy !== (i === 1) || copy !== prior.copy || prior.results.length !== regimes.length)
      throw Error("Changed cohort");
    const original = regimes.map((r, k) => {
      if (prior.results[k]?.regime !== r) throw Error("Missing condition");
      return study(opening, r, prior.results[k]);
    });
    return { copy, original, prospective: study(opening, "neutral") };
  });
  return { cases, transfer: cases.every((c) => c.prospective.reversed.paths > 0) };
}
try {
  const data = readFileSync(0, "utf8");
  const freeze = {
    parent: hash(data),
    sources: Object.fromEntries(files.map((f) => [f, hash(readFileSync(f, "utf8"))])),
  };
  const fingerprint = hash(JSON.stringify(freeze));
  const [mode, expected] = process.argv.slice(2);
  if (mode === "freeze") console.log(JSON.stringify({ freeze, fingerprint }, null, 2));
  else if (mode === "run" && expected === fingerprint)
    console.log(JSON.stringify({ freeze, fingerprint, ...run(JSON.parse(data)) }, null, 2));
  else throw Error("Changed freeze");
} catch {
  console.error("Stopped. Check the frozen opening, source files and parent ledgers.");
  process.exitCode = 1;
}
