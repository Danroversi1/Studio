import { readFileSync } from "node:fs";
import { acknowledgmentTrial } from "../lib/rehearsal/acknowledgment-trial";

try {
  const { parent, output, paired, acknowledgment } = JSON.parse(readFileSync(0, "utf8"));
  const result = acknowledgmentTrial(parent, output, paired);
  if (acknowledgment !== undefined && JSON.stringify(result) !== JSON.stringify(acknowledgment))
    throw Error();
  console.log(JSON.stringify(result));
} catch {
  console.error("Replay stopped. Check both parent studies and the lost-message controls.");
  process.exitCode = 1;
}
