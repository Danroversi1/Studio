import { readFileSync } from "node:fs";
import { prepareCommitments } from "./evening-registration";
try {
  console.log(JSON.stringify(prepareCommitments(readFileSync(0, "utf8")).pin, null, 2));
} catch {
  console.error("Expected the frozen opening and registered v8 sources.");
  process.exitCode = 2;
}
