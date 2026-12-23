import { readFileSync } from "node:fs";
import { prepareOutcomes } from "./outcome-registration";
try {
  console.log(JSON.stringify(prepareOutcomes(readFileSync(0, "utf8")).registration, null, 2));
} catch {
  console.error("Expected the frozen private opening and registered v2 sources.");
  process.exitCode = 2;
}
