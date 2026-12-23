// The strict exchange score alone controls exit. Initiative is scored separately.
import { goalBenchmark } from "../lib/rehearsal/goal-benchmark";

try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== "--json")) throw Error("Only --json is accepted");
  const result = goalBenchmark();
  const { fixture, judge, fingerprint, rows, original, passing, passed, required } = result;
  if (args.length) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(fixture, judge, "· 30 days on/off · deadlines kept · built-in readings · $0");
    console.log("Inputs", fingerprint);
    console.log("Seed         Awards  Matched  Traced  Gap  ΔHome  Linked  Wrong  Risk  Goal          Initiative  Strict");
    for (const r of rows) {
      const { traces } = r;
      const values = [
        [r.credits.filter(c => c.delta).length, 7], [r.matchedPicks, 7],
        [new Set(traces.map(t => t.decision)).size, 6], [new Set(traces.filter(t => t.gap.strict).map(t => t.decision)).size, 3],
        [r.changes.length, 5], [new Set(traces.flatMap(t => t.evenings)).size, 6],
        [traces.filter(t => t.wrong).length, 5], [traces.filter(t => t.risk).length, 4],
      ] as const;
      const outcomes = [...new Set(traces.map(t => t.later.outcome))].join("/") || "—";
      const initiative = r.initiativeStrict ? "PASS(gap)" : r.initiativePassed ? "PASS(tie)" : "FAIL";
      console.log(r.seed, values.map(([v, n]) => String(v).padStart(n)).join("  "),
        "", outcomes.padEnd(12), initiative.padEnd(11), r.passed ? "PASS" : "FAIL");
    }
    console.log("Gap requires a strict reversal. Linked counts later evening dates restored by both controls.");
    console.log("Goal compares later evidence for the same request. A dash means no traced choice.");
    console.log("\nTraced exchanges · off → on");
    for (const r of rows) for (const t of r.traces) {
      const credit = r.credits.find(c => c.observation === t.observation)!;
      console.log(r.seed, t.actor, "D" + credit.decisionDay, credit.family, "→ D" + credit.day, credit.signal,
        "Δ" + credit.delta.toFixed(4), "→ D" + t.day, t.from, "→", t.to, "·", t.later.outcome, t.later.reason);
    }
    console.log("\nInitiative · changed priority and observable meeting restored by both controls");
    for (const r of rows) for (const c of r.initiatives) {
      console.log(r.seed, c.actor, "D" + c.day, c.from, "→", c.to, "prior gap", c.gap,
        "· linked dates", c.dates.join(","),
        ...(c.offerOn || c.offerOff ? ["· first offer", c.offerOff ?? "?", "→", c.offerOn ?? "?", c.timing] : []));
    }
    console.log("Initiative", result.initiativePassing + "/10 · strict gaps", result.initiativeStrict + "/10",
      "· distinct initiative traces", result.initiativePatterns);
    const credits = rows.flatMap(r => r.credits).filter(c => c.delta);
    const silent = rows.flatMap(r => r.silentChecks);
    console.log("\nSilence penalties while a reader had taken up the check", silent.length,
      "· linked to a later exchange change", silent.filter(s => s.changedExchange).length);
    console.log("Nonzero lesson awards by actor", ...[...new Set(credits.map(c => c.actor))].sort().map(a =>
      a + " " + credits.filter(c => c.actor === a).length));
    console.log("Control seeds with positive raw and ranked gaps under 0.40", rows.filter(r => r.candidates.length).length + "/10");
    console.log("Original criteria", original + "/10");
    console.log("STRICT", passed ? "PASS" : "FAIL", passing + "/10 seeds · need", required + "/10");
  }
  process.exitCode = passed ? 0 : 1;
} catch (err) {
  console.error("Goal benchmark failed to evaluate.", err instanceof Error ? err.message : "Invalid input");
  process.exitCode = 2;
}
