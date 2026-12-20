import { readFileSync } from "node:fs";
import { relationshipTrial } from "../lib/rehearsal/relationship-trial";

try {
  const { parent, output } = JSON.parse(readFileSync(0, "utf8"));
  const result = relationshipTrial(parent);
  if (output !== undefined && JSON.stringify(output) !== JSON.stringify(result)) throw Error("Mismatch");
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(
    "Relationship replay stopped.",
    error instanceof Error && !(error instanceof SyntaxError) ? error.message : "Check the original archive.",
  );
  process.exitCode = 1;
}
