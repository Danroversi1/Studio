// Offline only. Read the private plan from stdin so observations, aims and
// beliefs never appear in arguments, errors or the printed report.
import { readFileSync } from "node:fs";
import { sensitivity, sensitivityTable } from "../lib/rehearsal/sensitivity";

try {
  const { openingHash, rows } = sensitivity(JSON.parse(readFileSync(0, "utf8")));
  console.log("Frozen opening", openingHash);
  console.log("Each cell shows receipts needed at one per day / resulting action on the supplied schedule.");
  console.log("Timing only and observed misreadings use ±0.5. The last column tests ±1 separately.");
  console.table(sensitivityTable(rows));
  if (!rows.some((r) => r.flips)) {
    console.log("No change in the single-action scenarios on this schedule.");
  }
} catch {
  console.error(
    "Preflight blocked. Check the frozen actors, policies, witnesses, dated sources and 30-day schedule.",
  );
  process.exitCode = 1;
}
