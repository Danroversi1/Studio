import { readFileSync } from "node:fs";
import { readOpening } from "../lib/rehearsal/emergence-opening";
import { scanOpening } from "../lib/rehearsal/emergence-scan";

try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== "--json")) throw Error();
  const result = scanOpening(readOpening(readFileSync(0, "utf8")));
  if (args.length) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(result.fixture, result.mode, "·", result.calendars, "calendars ·", result.paths, result.paths === 1 ? "distinct history" : "distinct histories");
    console.log("Choices             Total    Tied    Conflict    <.25    <.40    <.60");
    for (const key of ["grossExchange", "exchange", "grossInitiative", "initiative"] as const) {
      const g = result[key];
      console.log(key.padEnd(17), [g.total, g.ties, g.conflicts, g.under25, g.under40, g.under60]
        .map((v,i) => String(v).padStart([7,7,11,7,7,7][i])).join(" "));
    }
    console.log("Threshold coverage by calendar");
    for (const key of ["grossExchange", "exchange", "grossInitiative", "initiative"] as const) {
      const { under25, under40, under60 } = result[key].seeds;
      console.log(key.padEnd(17), " <.25", under25, " <.40", under40, " <.60", under60);
    }
    console.log("Gross includes options without prior creditable evidence. Thresholds exclude ties and equality.");
    console.log(result.eligible ? "Eligible for a separate score at 0.40." : "STOP · No supported lead below 0.40.");
  }
} catch {
  console.error("Expected the frozen private Emergence opening and optionally --json. No results reported.");
  process.exitCode = 2;
}
