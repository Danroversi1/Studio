// Private inputs and private output only. No network or persistence.
import { readFileSync } from "node:fs";
import { replayExchange } from "../lib/rehearsal/exchange-trial";

try {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const comparison = replayExchange(input);
  if (input.comparison && JSON.stringify(comparison) !== JSON.stringify(input.comparison))
    throw Error("Changed output");
  console.log(JSON.stringify(comparison, null, 2));
} catch {
  console.error(
    "Offline replay blocked. Check the seed, original plan, prior review and next-day opportunity.",
  );
  process.exitCode = 1;
}
