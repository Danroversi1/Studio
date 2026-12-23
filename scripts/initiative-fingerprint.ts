import { readFileSync } from "node:fs";
import { prepareInitiative } from "./initiative-registration";
try {
  console.log(JSON.stringify(prepareInitiative(readFileSync(0, "utf8")).pin, null, 2));
} catch {
  console.error("Expected the frozen opening and registered v6 sources.");
  process.exitCode = 2;
}
