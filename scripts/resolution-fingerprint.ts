import { readFileSync } from "node:fs";
import { prepareResolution } from "./resolution-registration";
try {
  console.log(JSON.stringify(prepareResolution(readFileSync(0, "utf8")).pin, null, 2));
} catch {
  console.error("Expected the frozen opening and registered v10 sources.");
  process.exitCode = 2;
}
