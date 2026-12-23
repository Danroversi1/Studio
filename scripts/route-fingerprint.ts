import { readFileSync } from "node:fs";
import { prepareRoutes } from "./route-registration";

try {
  console.log(JSON.stringify(prepareRoutes(readFileSync(0, "utf8")).pin, null, 2));
} catch {
  console.error("Unable to fingerprint the frozen Emergence opening.");
  process.exitCode = 2;
}
