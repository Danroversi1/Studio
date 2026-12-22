import { readFileSync } from "node:fs";
import { gradedPreflight } from "../lib/rehearsal/graded-preflight";

try {
  const result = gradedPreflight(JSON.parse(readFileSync(0, "utf8")));
  console.log(JSON.stringify(result, null, 2));
  if (!result.ready) process.exitCode = 2;
} catch {
  console.error("Preflight stopped. Check the frozen archive and schedule.");
  process.exitCode = 1;
}
