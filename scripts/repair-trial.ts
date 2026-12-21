import { readFileSync } from "node:fs";
import { repairTrial } from "../lib/rehearsal/repair-trial";

try {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const actual = repairTrial(input);
  if (input.repair !== undefined && JSON.stringify(input.repair) !== JSON.stringify(actual)) throw Error();
  console.log(JSON.stringify(actual));
} catch {
  console.error("Repair rehearsal stopped. Verify the private archives and matched controls.");
  process.exitCode = 1;
}
