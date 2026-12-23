// Print a digest only. No engine entry points, database clients or file writes.
import { readFileSync } from "node:fs";
import { readOpening, fingerprint, protocol } from "../lib/rehearsal/emergence-opening";

try {
  if (process.argv.length !== 2) throw Error();
  const opening = readOpening(readFileSync(0, "utf8"));
  console.log(JSON.stringify({ protocol, sha256: fingerprint(opening) }, null, 2));
} catch {
  console.error("Could not freeze the private Emergence opening.");
  process.exitCode = 2;
}
