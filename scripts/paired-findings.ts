import { readFileSync } from "node:fs";
import { pairedFindings } from "../lib/rehearsal/paired-findings";

try {
  const { parent, output, paired } = JSON.parse(readFileSync(0, "utf8"));
  const result = pairedFindings(parent, output);
  if (paired !== undefined && JSON.stringify(paired) !== JSON.stringify(result)) throw Error();
  console.log(JSON.stringify(result));
} catch {
  console.error("Paired replay stopped. Check the frozen archive, original wait and control inputs.");
  process.exitCode = 1;
}
