import { readFileSync } from "node:fs";
import { prepareIntentions } from "./intention-registration";
try {
  console.log(JSON.stringify(prepareIntentions(readFileSync(0, "utf8")).pin, null, 2));
} catch {
  console.error("Expected the frozen opening and registered v7 sources.");
  process.exitCode = 2;
}
