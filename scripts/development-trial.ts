// Offline only. All input and output are private. No network, stored keys,
// scene approvals, publishing hooks or retries.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { commitmentTrial } from "../lib/rehearsal/commitment-trial";
import { combinePairs, prepareTrial, runPair } from "../lib/rehearsal/trial-nine";

try {
  const bytes = readFileSync(0);
  const { archive, opening } = JSON.parse(bytes.toString("utf8"));
  const protocol = createHash("sha256").update(readFileSync("docs/trial-nine.md")).digest("hex");
  if (opening.protocol !== protocol || opening.deadline !== null || opening.workCompletion !== null ||
      opening.permissions !== null || opening.personalFavor !== null)
    throw Error("Changed experiment");
  const trial = prepareTrial(archive, opening.priorities);
  const results = combinePairs(Array.from({ length: 100 }, (_, i) => runPair(trial, i)));
  const commitments = commitmentTrial(trial, opening.lead, opening.hypothetical);
  console.log(JSON.stringify({
    inputSHA256: createHash("sha256").update(bytes).digest("hex"),
    protocol, preflight: trial.preflight, results, commitments,
  }, null, 2));
} catch {
  console.error("Trial stopped. Check the private opening, archive, index coverage and matched controls.");
  process.exitCode = 1;
}
