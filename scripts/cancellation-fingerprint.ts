import { readFileSync } from "node:fs";
import { prepareCancellations } from "./cancellation-registration";
try {
  console.log(JSON.stringify(prepareCancellations(readFileSync(0, "utf8")).pin, null, 2));
} catch {
  console.error("Expected the frozen opening and registered v9 sources.");
  process.exitCode = 2;
}
