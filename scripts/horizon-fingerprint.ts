import { readFileSync } from "node:fs";
import { prepareHorizon } from "./horizon-registration";
try {
  console.log(JSON.stringify(prepareHorizon(readFileSync(0, "utf8")).pin, null, 2));
} catch {
  console.error("Expected the frozen opening and registered v5 sources.");
  process.exitCode = 2;
}
