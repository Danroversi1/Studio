// Print a digest only. No engine entry points, database clients or file writes.
import { readFileSync } from "node:fs";
import { prepareOpening, fingerprint, protocol } from "../lib/rehearsal/emergence-opening";

try {
  const opening = prepareOpening(readFileSync(0, "utf8"));
  console.log(JSON.stringify({ protocol, sha256: fingerprint(opening) }, null, 2));
} catch {
  console.error("Could not freeze the private Emergence opening.");
  process.exitCode = 2;
}
