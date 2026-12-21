import { readFileSync } from "node:fs";
import { communicationTrial } from "../lib/rehearsal/communication-trial";

try {
  const { parent, output, paired, acknowledgment, setup, communication } = JSON.parse(
    readFileSync(0, "utf8"),
  );
  const study = communicationTrial(parent, output, paired, acknowledgment, setup);
  if (communication !== undefined && JSON.stringify(study) !== JSON.stringify(communication)) throw Error();
  console.log(JSON.stringify(study));
} catch {
  console.error("Communication replay stopped. Check the private opening, parent studies and controls.");
  process.exitCode = 1;
}
