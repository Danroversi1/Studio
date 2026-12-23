import { readFileSync } from "node:fs";
import { prepareExploration } from "./exploration-registration";
try {
  console.log(JSON.stringify(prepareExploration(readFileSync(0, "utf8")).pin, null, 2));
} catch {
  console.error("Expected the frozen opening and registered v4 sources.");
  process.exitCode = 2;
}
