// No credentials, stdin or external data. The exit status expresses the
// experimental result independently of the unit tests for this instrument.
import { benchmark, required } from "../lib/rehearsal/learning-benchmark";

try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== "--json")) throw Error("Unexpected option");
  const result = benchmark();
  const { rows, passed, passing, diagnostic } = result;
  if (args.length) {
    console.log(JSON.stringify({ protocol: "learning-v1", required, ...result }, null, 2));
  } else {
    console.log("learning-v1   30 days per arm   native preferences on/off   built-in readings   $0");
    console.log("Frozen inputs", result.fingerprint);
    console.log("Seed        Lessons  Matched  Used  Flips  Traced  Home on/off  ΔHome  Linked  Wrong  Risk  Result");
    for (const r of rows) {
      const counts = [
        [r.lessons, 7], [r.matchedPicks, 7], [r.exercised, 4], [r.flips, 5],
        [new Set(r.traces.map(t => t.actor + "/" + t.day)).size, 6],
        [r.homeOn + "/" + r.homeOff, 11], [r.changed.length, 5],
        [new Set(r.traces.flatMap(t => t.evenings)).size, 6],
        [r.traces.filter(t => t.finding === "wrong request").length, 5],
        [r.traces.filter(t => t.finding === "capacity transfer").length, 4],
      ] as const;
      console.log(r.seed, counts.map(([v, width]) => String(v).padStart(width)).join("  "), r.passed ? " PASS" : " FAIL");
    }
    console.log("Used = matched decisions with changed preferences. Linked = differing evening dates restored by both controls.");
    console.log("Wrong = credit assigned to the wrong request. Risk = a capacity denial discouraged a private check.");
    console.log("\nDecision traces (off → on)");
    for (const r of rows) for (const t of r.traces) {
      console.log(r.seed, t.actor, "D" + t.requestDay, "→ D" + t.lessonDay, t.receipt,
        "Δ" + t.delta.toFixed(3), "→ D" + t.day, t.kind, t.from, "→", t.to,
        t.tied ? "(prior tie)" : "(unequal priors)", ...(t.finding ? [t.finding] : []),
        t.evenings.length ? "→ home D" + t.evenings.join(", D") : "· no linked evening");
    }
    if (!rows.some(r => r.traces.length)) console.log("No isolated changes.");
    console.log("\nUnscored diagnostic · remove only the day-10 booking from both arms");
    const linked = diagnostic.filter(r => r.passed);
    console.log(linked.length + "/" + diagnostic.length, "with all three effects", linked.map(r => r.seed).join(", ") || "none");
    const traced = rows.filter(r => r.traces.length);
    console.log("\nPrimary seeds with isolated decision changes", traced.length + "/" + rows.length,
      "· including changes from unequal priors", traced.filter(r => r.traces.some(t => !t.tied)).length);
    console.log("PRIMARY", passed ? "PASS" : "FAIL", passing + "/" + rows.length,
      "seeds with a traced decision and a linked evening · need", required + "/" + rows.length);
  }
  process.exitCode = passed ? 0 : 1;
} catch {
  console.error("Learning benchmark could not be evaluated. Check the frozen inputs and decision audit. Only --json is optional.");
  process.exitCode = 2;
}
